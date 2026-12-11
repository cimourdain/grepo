//! The images of the naming rules, read as data URLs (the page's security policy only allows
//! `data:` images): local files, cached by modification time, and `https:` addresses, downloaded
//! once into the app's data folder (PNG and JPEG shrunk to the size the cards show). The same
//! loader, with a smaller size and a folder of its own, serves the custom tools' icons.

use crate::config::expand_path;
use crate::rules::{is_remote_image_url, RepoRules};
use base64::{engine::general_purpose::STANDARD, Engine};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::future::Future;
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};

/// The biggest image read or downloaded (bytes).
pub const MAX_IMAGE_BYTES: usize = 1_000_000;
/// How long a failed download isn't tried again.
pub const RETRY_AFTER: Duration = Duration::from_secs(5 * 60);
/// How long an address is given to answer.
const TIMEOUT: Duration = Duration::from_secs(5);
const IMAGE_TYPES: [&str; 5] = [
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/webp",
    "image/svg+xml",
];
/// The tallest a rule's image is kept: the biggest card title's height, at twice the density.
pub const RULE_IMAGE_MAX_HEIGHT: u32 = 88;
/// The tallest a tool's icon is kept: the buttons show it 16 pixels high, at twice the density.
pub const TOOL_ICON_MAX_HEIGHT: u32 = 32;
const JPEG_QUALITY: u8 = 90;

fn mime_of(path: &str) -> Option<&'static str> {
    let extension = Path::new(path).extension()?.to_str()?.to_lowercase();
    Some(match extension.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        _ => return None,
    })
}

fn data_url(mime: &str, bytes: &[u8]) -> String {
    format!("data:{mime};base64,{}", STANDARD.encode(bytes))
}

/// Shrinks a PNG or JPEG taller than `max_height`; other types and small images are kept.
pub fn resize_image_to(bytes: &[u8], mime: &str, max_height: u32) -> Vec<u8> {
    let format = match mime {
        "image/png" => image::ImageFormat::Png,
        "image/jpeg" => image::ImageFormat::Jpeg,
        _ => return bytes.to_vec(),
    };
    let Ok(decoded) = image::load_from_memory_with_format(bytes, format) else {
        return bytes.to_vec();
    };
    if decoded.height() <= max_height {
        return bytes.to_vec();
    }
    let width = (f64::from(decoded.width()) * f64::from(max_height) / f64::from(decoded.height()))
        .round()
        .max(1.0) as u32;
    let resized = decoded.resize_exact(width, max_height, image::imageops::FilterType::Lanczos3);
    let mut out = std::io::Cursor::new(Vec::new());
    let written = if format == image::ImageFormat::Png {
        resized.write_to(&mut out, image::ImageFormat::Png)
    } else {
        let encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, JPEG_QUALITY);
        resized.to_rgb8().write_with_encoder(encoder)
    };
    if written.is_ok() {
        out.into_inner()
    } else {
        bytes.to_vec()
    }
}

/// What downloads an address: its content type and bytes.
pub type Download = Result<(String, Vec<u8>), String>;
/// The network, injected.
pub type Fetcher =
    Arc<dyn Fn(String) -> Pin<Box<dyn Future<Output = Download> + Send>> + Send + Sync>;

/// A fetcher over HTTP: `https:` only (a redirection must not leave it), a few seconds, a size
/// limit, and a `User-Agent` naming the app.
pub fn http_fetcher() -> Fetcher {
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.url().scheme() == "https" {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .timeout(TIMEOUT)
        // Some hosts (Wikimedia's among them) refuse a request that doesn't say who makes it.
        .user_agent(concat!(
            "Grepo/",
            env!("CARGO_PKG_VERSION"),
            " (+https://github.com/cimourdain/grepo)"
        ))
        .build()
        .unwrap_or_default();
    Arc::new(move |url| {
        let client = client.clone();
        Box::pin(async move {
            let mut response = client.get(&url).send().await.map_err(|e| e.to_string())?;
            if !response.status().is_success() || response.url().scheme() != "https" {
                return Err("Not an image.".into());
            }
            let kind = response
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.split(';').next())
                .map(|v| v.trim().to_lowercase())
                .unwrap_or_default();
            let mut bytes: Vec<u8> = Vec::new();
            while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
                bytes.extend_from_slice(&chunk);
                if bytes.len() > MAX_IMAGE_BYTES {
                    return Err("Too big.".into());
                }
            }
            Ok((kind, bytes))
        })
    })
}

/// The images downloaded from `https:` addresses, kept in a folder.
pub struct RemoteImages {
    folder: PathBuf,
    fetcher: Fetcher,
    images: Mutex<HashMap<String, String>>,
    failures: Mutex<HashMap<String, Instant>>,
    max_height: u32,
}

impl RemoteImages {
    pub fn new(folder: PathBuf, fetcher: Fetcher) -> Self {
        Self {
            folder,
            fetcher,
            images: Mutex::default(),
            failures: Mutex::default(),
            max_height: RULE_IMAGE_MAX_HEIGHT,
        }
    }

    /// Keeps the images no taller than `max_height` pixels.
    pub fn with_max_height(mut self, max_height: u32) -> Self {
        self.max_height = max_height;
        self
    }

    fn file(&self, url: &str) -> PathBuf {
        let digest = Sha256::digest(url.as_bytes());
        self.folder.join(
            digest
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect::<String>(),
        )
    }

    /// The image already downloaded, from memory or the folder; no network.
    pub fn cached(&self, url: &str) -> Option<String> {
        if let Some(known) = self.images.lock().ok()?.get(url) {
            return Some(known.clone());
        }
        if !is_remote_image_url(url) {
            return None;
        }
        let saved = fs::read_to_string(self.file(url)).ok()?;
        if !saved.starts_with("data:image/") {
            return None;
        }
        self.images
            .lock()
            .ok()?
            .insert(url.to_string(), saved.clone());
        Some(saved)
    }

    /// The image of an address, downloaded when it isn't yet (and not tried again for a few
    /// minutes after a failure); `None` when it can't be shown.
    pub async fn load(&self, url: &str) -> Option<String> {
        if let Some(known) = self.cached(url) {
            return Some(known);
        }
        if !is_remote_image_url(url) {
            return None;
        }
        let failed = self.failures.lock().ok()?.get(url).copied();
        if failed.is_some_and(|at| at.elapsed() < RETRY_AFTER) {
            return None;
        }
        self.download(url).await
    }

    /// Downloads an address again; the previous image is kept when it fails.
    pub async fn reload(&self, url: &str) -> Option<String> {
        if is_remote_image_url(url) {
            self.download(url).await
        } else {
            None
        }
    }

    async fn download(&self, url: &str) -> Option<String> {
        match self.read(url).await {
            Ok(image) => {
                if let Ok(mut images) = self.images.lock() {
                    images.insert(url.to_string(), image.clone());
                }
                if let Ok(mut failures) = self.failures.lock() {
                    failures.remove(url);
                }
                self.save(url, &image);
                Some(image)
            }
            Err(_) => {
                if let Ok(mut failures) = self.failures.lock() {
                    failures.insert(url.to_string(), Instant::now());
                }
                None
            }
        }
    }

    async fn read(&self, url: &str) -> Result<String, String> {
        let (kind, bytes) = (self.fetcher)(url.to_string()).await?;
        if !IMAGE_TYPES.contains(&kind.as_str()) || bytes.len() > MAX_IMAGE_BYTES {
            return Err("Not an image.".into());
        }
        Ok(data_url(
            &kind,
            &resize_image_to(&bytes, &kind, self.max_height),
        ))
    }

    fn save(&self, url: &str, image: &str) {
        // Kept in memory only when the folder can't be written.
        if fs::create_dir_all(&self.folder).is_err() {
            return;
        }
        let file = self.file(url);
        let part = file.with_extension("part");
        if fs::write(&part, image).is_ok() {
            let _ = fs::rename(&part, &file);
        }
    }
}

/// Reads the rules' images.
pub struct ImageLoader {
    home: String,
    remote: Option<RemoteImages>,
    cache: Mutex<HashMap<String, (SystemTime, Option<String>)>>,
    max_height: u32,
}

impl ImageLoader {
    pub fn new(home: &str, remote: Option<RemoteImages>) -> Self {
        Self {
            home: home.to_string(),
            remote,
            cache: Mutex::default(),
            max_height: RULE_IMAGE_MAX_HEIGHT,
        }
    }

    /// Keeps the local images no taller than `max_height` pixels (the remote ones follow their
    /// own `RemoteImages`).
    pub fn with_max_height(mut self, max_height: u32) -> Self {
        self.max_height = max_height;
        self
    }

    /// Downloads the images of addresses not yet kept, so that the next display is served from the
    /// folder, with no request.
    pub async fn prefetch_urls(&self, urls: &[String]) {
        futures_util::future::join_all(urls.iter().map(|url| self.fetch(url))).await;
    }

    /// The image of an `https:` address, downloaded when it isn't yet.
    pub async fn fetch(&self, url: &str) -> Option<String> {
        self.remote.as_ref()?.load(url).await
    }

    /// Downloads an address's image again.
    pub async fn reload(&self, url: &str) -> Option<String> {
        self.remote.as_ref()?.reload(url).await
    }

    /// Downloads the remote images the rules use, so that the synchronous `load` finds them.
    pub async fn prefetch(&self, rules: &RepoRules) {
        let urls: Vec<&str> = rules
            .naming_rules
            .iter()
            .chain(&rules.branch_rules)
            .filter(|rule| rule.kind == "remote-image")
            .map(|rule| rule.value.as_str())
            .collect();
        futures_util::future::join_all(urls.into_iter().map(|url| self.fetch(url))).await;
    }

    /// The image of a rule as a data URL: an `https:` address's already downloaded one when
    /// `remote`, else a file (`~` and `${HOME}` allowed); `None` when it can't be shown.
    pub fn load(&self, path: &str, remote: bool) -> Option<String> {
        if remote {
            return self.remote.as_ref()?.cached(path);
        }
        let file = expand_path(path, &self.home);
        let mime = mime_of(&file)?;
        let metadata = fs::metadata(&file).ok()?;
        let modified = metadata.modified().ok()?;
        let mut cache = self.cache.lock().ok()?;
        if let Some((at, url)) = cache.get(&file) {
            if *at == modified {
                return url.clone();
            }
        }
        let url = (metadata.is_file() && metadata.len() as usize <= MAX_IMAGE_BYTES)
            .then(|| {
                fs::read(&file)
                    .ok()
                    .map(|bytes| data_url(mime, &resize_image_to(&bytes, mime, self.max_height)))
            })
            .flatten();
        cache.insert(file, (modified, url.clone()));
        url
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use tauri::async_runtime::block_on;

    fn png(width: u32, height: u32) -> Vec<u8> {
        let image = image::RgbaImage::from_pixel(width, height, image::Rgba([10, 20, 30, 255]));
        let mut out = std::io::Cursor::new(Vec::new());
        image.write_to(&mut out, image::ImageFormat::Png).unwrap();
        out.into_inner()
    }

    fn counting(kind: &'static str, bytes: Vec<u8>, calls: Arc<AtomicUsize>) -> Fetcher {
        Arc::new(move |_| {
            calls.fetch_add(1, Ordering::SeqCst);
            let (kind, bytes) = (kind.to_string(), bytes.clone());
            Box::pin(async move { Ok((kind, bytes)) })
        })
    }

    #[test]
    fn a_local_image_is_a_data_url_and_other_files_are_not() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a.png"), [1u8, 2, 3]).unwrap();
        fs::write(dir.path().join("a.txt"), "x").unwrap();
        fs::write(dir.path().join("big.png"), vec![0u8; MAX_IMAGE_BYTES + 1]).unwrap();
        let loader = ImageLoader::new("/h", None);
        let path = |name: &str| dir.path().join(name).to_string_lossy().into_owned();
        assert_eq!(
            loader.load(&path("a.png"), false).unwrap(),
            "data:image/png;base64,AQID"
        );
        assert_eq!(loader.load(&path("a.txt"), false), None);
        assert_eq!(loader.load(&path("big.png"), false), None);
        assert_eq!(loader.load(&path("none.png"), false), None);
        assert_eq!(loader.load("https://x/i.png", true), None);
    }

    #[test]
    fn the_home_folder_is_expanded() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a.svg"), "<svg/>").unwrap();
        let loader = ImageLoader::new(dir.path().to_str().unwrap(), None);
        assert!(loader
            .load("~/a.svg", false)
            .unwrap()
            .starts_with("data:image/svg+xml;base64,"));
    }

    #[test]
    fn a_changed_file_is_read_again() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("a.png");
        fs::write(&file, [1u8]).unwrap();
        let loader = ImageLoader::new("/h", None);
        let first = loader.load(file.to_str().unwrap(), false);
        fs::write(&file, [2u8]).unwrap();
        let later = std::time::SystemTime::now() + Duration::from_secs(5);
        fs::File::options()
            .write(true)
            .open(&file)
            .unwrap()
            .set_modified(later)
            .unwrap();
        assert_ne!(loader.load(file.to_str().unwrap(), false), first);
    }

    #[test]
    fn shrinks_a_tall_png_only() {
        let tall = resize_image_to(&png(100, 400), "image/png", RULE_IMAGE_MAX_HEIGHT);
        let decoded = image::load_from_memory(&tall).unwrap();
        assert_eq!(
            (decoded.width(), decoded.height()),
            (22, RULE_IMAGE_MAX_HEIGHT)
        );
        let small = png(10, 10);
        assert_eq!(
            resize_image_to(&small, "image/png", RULE_IMAGE_MAX_HEIGHT),
            small
        );
        assert_eq!(
            resize_image_to(&[1, 2, 3], "image/png", RULE_IMAGE_MAX_HEIGHT),
            vec![1, 2, 3]
        );
        assert_eq!(
            resize_image_to(&[1, 2, 3], "image/gif", RULE_IMAGE_MAX_HEIGHT),
            vec![1, 2, 3]
        );
    }

    #[test]
    fn downloads_once_then_reads_the_saved_image() {
        let dir = tempfile::tempdir().unwrap();
        let calls = Arc::new(AtomicUsize::new(0));
        let url = "https://example.org/i.png";
        let remote = RemoteImages::new(
            dir.path().to_path_buf(),
            counting("image/png", png(4, 4), calls.clone()),
        );
        let first = block_on(remote.load(url)).unwrap();
        assert!(first.starts_with("data:image/png;base64,"));
        assert_eq!(block_on(remote.load(url)).as_deref(), Some(first.as_str()));
        assert_eq!(calls.load(Ordering::SeqCst), 1);
        // Another run finds it in the folder.
        let again = RemoteImages::new(
            dir.path().to_path_buf(),
            counting("image/png", vec![], calls.clone()),
        );
        assert_eq!(again.cached(url).as_deref(), Some(first.as_str()));
        assert_eq!(block_on(again.reload(url)).map(|_| ()), Some(()));
        assert_eq!(calls.load(Ordering::SeqCst), 2);
    }

    #[test]
    fn refuses_what_is_not_an_image_and_waits_before_trying_again() {
        let dir = tempfile::tempdir().unwrap();
        let calls = Arc::new(AtomicUsize::new(0));
        let remote = RemoteImages::new(
            dir.path().to_path_buf(),
            counting("text/html", vec![1], calls.clone()),
        );
        let url = "https://example.org/page";
        assert_eq!(block_on(remote.load(url)), None);
        assert_eq!(block_on(remote.load(url)), None);
        assert_eq!(calls.load(Ordering::SeqCst), 1);
        assert_eq!(block_on(remote.load("http://example.org/i.png")), None);
        assert_eq!(calls.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn a_failed_reload_keeps_the_previous_image() {
        let dir = tempfile::tempdir().unwrap();
        let url = "https://example.org/i.png";
        let good = RemoteImages::new(
            dir.path().to_path_buf(),
            counting("image/png", png(4, 4), Arc::default()),
        );
        let image = block_on(good.load(url)).unwrap();
        let failing: Fetcher = Arc::new(|_| Box::pin(async { Err("down".to_string()) }));
        let remote = RemoteImages::new(dir.path().to_path_buf(), failing);
        assert_eq!(block_on(remote.reload(url)), None);
        assert_eq!(remote.cached(url).as_deref(), Some(image.as_str()));
    }

    #[test]
    fn prefetches_the_remote_images_of_the_rules() {
        let dir = tempfile::tempdir().unwrap();
        let calls = Arc::new(AtomicUsize::new(0));
        let remote = RemoteImages::new(
            dir.path().to_path_buf(),
            counting("image/png", png(4, 4), calls.clone()),
        );
        let loader = ImageLoader::new("/h", Some(remote));
        let rule = |kind: &str, value: &str| crate::rules::NamingRule {
            search: "a".into(),
            kind: kind.into(),
            value: value.into(),
        };
        let rules = RepoRules {
            naming_rules: vec![
                rule("remote-image", "https://example.org/a.png"),
                rule("text", "x"),
            ],
            branch_rules: vec![rule("remote-image", "https://example.org/b.png")],
            ..Default::default()
        };
        block_on(loader.prefetch(&rules));
        assert_eq!(calls.load(Ordering::SeqCst), 2);
        assert!(loader.load("https://example.org/a.png", true).is_some());
    }

    #[test]
    fn a_tool_icon_is_shrunk_kept_and_not_downloaded_again() {
        let dir = tempfile::tempdir().unwrap();
        let calls = Arc::new(AtomicUsize::new(0));
        let make = || {
            ImageLoader::new(
                "/h",
                Some(
                    RemoteImages::new(
                        dir.path().to_path_buf(),
                        counting("image/png", png(100, 400), calls.clone()),
                    )
                    .with_max_height(TOOL_ICON_MAX_HEIGHT),
                ),
            )
            .with_max_height(TOOL_ICON_MAX_HEIGHT)
        };
        let url = "https://example.com/tool.png".to_string();
        let loader = make();
        block_on(loader.prefetch_urls(std::slice::from_ref(&url)));
        let shown = loader.load(&url, true).unwrap();
        let bytes = STANDARD
            .decode(shown.trim_start_matches("data:image/png;base64,"))
            .unwrap();
        let decoded = image::load_from_memory(&bytes).unwrap();
        assert_eq!(decoded.height(), TOOL_ICON_MAX_HEIGHT);
        assert_eq!(block_on(loader.fetch(&url)).unwrap(), shown);
        // Another start of the app reads the folder: no request.
        assert_eq!(block_on(make().fetch(&url)).unwrap(), shown);
        assert_eq!(calls.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn a_local_icon_is_shrunk_too() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("tall.png"), png(100, 400)).unwrap();
        let loader = ImageLoader::new("/h", None).with_max_height(TOOL_ICON_MAX_HEIGHT);
        let shown = loader
            .load(&dir.path().join("tall.png").to_string_lossy(), false)
            .unwrap();
        let bytes = STANDARD
            .decode(shown.trim_start_matches("data:image/png;base64,"))
            .unwrap();
        assert_eq!(
            image::load_from_memory(&bytes).unwrap().height(),
            TOOL_ICON_MAX_HEIGHT
        );
    }
}
