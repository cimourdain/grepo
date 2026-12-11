//! Regular expressions as the page writes them: what JavaScript's `new RegExp(text, 'i')` and
//! `String.prototype.replace` do, on the `fancy-regex` engine (look-around and back-references
//! work as they do in JavaScript).

use fancy_regex::{Captures, Regex, RegexBuilder};

/// Compiles a case-insensitive expression.
pub fn compile_insensitive(search: &str) -> Result<Regex, String> {
    RegexBuilder::new(search)
        .case_insensitive(true)
        .build()
        .map_err(|error| error.to_string())
}

/// Compiles a rule's search; `None` when it is empty or invalid.
pub fn compile_rule(search: &str) -> Option<Regex> {
    if search.trim().is_empty() {
        return None;
    }
    compile_insensitive(search).ok()
}

/// Tells whether an expression matches a text (a text that makes the engine give up doesn't match).
pub fn is_match(pattern: &Regex, text: &str) -> bool {
    pattern.is_match(text).unwrap_or(false)
}

/// Replaces the first match with a template, where `$1`…`$99` are groups, `$&` the match, `` $` ``
/// and `$'` what is before and after it, `$<name>` a named group and `$$` a dollar sign.
pub fn replace_first(pattern: &Regex, text: &str, template: &str) -> String {
    let Ok(Some(captures)) = pattern.captures(text) else {
        return text.to_string();
    };
    let whole = captures.get(0).unwrap();
    let mut out = String::from(&text[..whole.start()]);
    out.push_str(&expand(template, &captures, text));
    out.push_str(&text[whole.end()..]);
    out
}

/// Replaces the first match with a fixed text.
pub fn replace_first_with(pattern: &Regex, text: &str, replacement: &str) -> String {
    let Ok(Some(captures)) = pattern.captures(text) else {
        return text.to_string();
    };
    let whole = captures.get(0).unwrap();
    format!(
        "{}{}{}",
        &text[..whole.start()],
        replacement,
        &text[whole.end()..]
    )
}

fn expand(template: &str, captures: &Captures, text: &str) -> String {
    let whole = captures.get(0).unwrap();
    let groups = captures.len();
    let chars: Vec<char> = template.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] != '$' || i + 1 >= chars.len() {
            out.push(chars[i]);
            i += 1;
            continue;
        }
        match chars[i + 1] {
            '$' => {
                out.push('$');
                i += 2;
            }
            '&' => {
                out.push_str(whole.as_str());
                i += 2;
            }
            '`' => {
                out.push_str(&text[..whole.start()]);
                i += 2;
            }
            '\'' => {
                out.push_str(&text[whole.end()..]);
                i += 2;
            }
            '<' => {
                let named = chars[i + 2..]
                    .iter()
                    .position(|c| *c == '>')
                    .and_then(|end| {
                        let name: String = chars[i + 2..i + 2 + end].iter().collect();
                        captures.name(&name).map(|m| (end, m.as_str().to_string()))
                    });
                if let Some((end, value)) = named {
                    out.push_str(&value);
                    i += end + 3;
                } else {
                    out.push('$');
                    i += 1;
                }
            }
            digit if digit.is_ascii_digit() => {
                let one = digit.to_digit(10).unwrap() as usize;
                let two = chars
                    .get(i + 2)
                    .and_then(|c| c.to_digit(10))
                    .map(|d| one * 10 + d as usize);
                let (index, length) = match two {
                    Some(n) if n >= 1 && n < groups => (n, 3),
                    _ if one >= 1 && one < groups => (one, 2),
                    _ => (0, 0),
                };
                if length == 0 {
                    out.push('$');
                    i += 1;
                } else {
                    out.push_str(captures.get(index).map_or("", |m| m.as_str()));
                    i += length;
                }
            }
            _ => {
                out.push('$');
                i += 1;
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_without_case() {
        assert!(is_match(
            &compile_insensitive("^SHOP-").unwrap(),
            "shop-web"
        ));
    }

    #[test]
    fn an_empty_or_invalid_rule_has_no_expression() {
        assert!(compile_rule("  ").is_none());
        assert!(compile_rule("(").is_none());
    }

    #[test]
    fn replaces_the_first_match_with_groups() {
        let pattern = compile_insensitive("(\\w+)-(\\w+)").unwrap();
        assert_eq!(replace_first(&pattern, "a-b c-d", "$2/$1"), "b/a c-d");
        assert_eq!(replace_first(&pattern, "a-b", "$$ $& $3 $0"), "$ a-b $3 $0");
    }

    #[test]
    fn expands_named_groups_and_the_surroundings() {
        let pattern = compile_insensitive("(?<n>b)").unwrap();
        assert_eq!(replace_first(&pattern, "abc", "[$<n>|$`|$']"), "a[b|a|c]c");
    }

    #[test]
    fn leaves_a_text_without_match_alone() {
        let pattern = compile_insensitive("x").unwrap();
        assert_eq!(replace_first(&pattern, "abc", "y"), "abc");
        assert_eq!(replace_first_with(&pattern, "abc", "y"), "abc");
    }

    #[test]
    fn a_look_around_works() {
        let pattern = compile_insensitive("a(?=b)").unwrap();
        assert_eq!(replace_first_with(&pattern, "acab", "X"), "acXb");
    }
}
