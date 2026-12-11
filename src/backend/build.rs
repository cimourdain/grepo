fn main() {
    // A local build (`GREPO_BUILD=local`) has its own name and icon: see `desktop::flavor`.
    println!("cargo:rerun-if-env-changed=GREPO_BUILD");
    tauri_build::build()
}
