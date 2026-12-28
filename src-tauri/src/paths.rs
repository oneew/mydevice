//! Lokasi data SandiDesk + helper kecil untuk laporan/bukti.
//! Semua data fork disimpan di `%LOCALAPPDATA%\SandiDesk\...` (tidak pernah di Program Files).

use std::path::{Path, PathBuf};

pub fn app_data_dir() -> PathBuf {
    let base = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| {
        std::env::temp_dir().to_string_lossy().into_owned()
    });
    PathBuf::from(base).join("SandiDesk")
}

pub fn subdir(name: &str) -> PathBuf {
    app_data_dir().join(name)
}

pub fn audit_dir() -> PathBuf {
    subdir("audit")
}

pub fn baselines_dir() -> PathBuf {
    subdir("baselines")
}

pub fn evidence_dir() -> PathBuf {
    subdir("evidence")
}

pub fn reports_dir() -> PathBuf {
    subdir("reports")
}

pub fn utc_now_rfc3339() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

pub fn local_stamp() -> String {
    chrono::Local::now().format("%Y%m%d-%H%M%S").to_string()
}

pub fn local_month() -> String {
    chrono::Local::now().format("%Y-%m").to_string()
}

pub fn truncate_chars(s: &str, max: usize) -> String {
    let count = s.chars().count();
    if count <= max {
        return s.to_string();
    }
    if max <= 1 {
        return s.chars().take(max).collect();
    }
    let mut out: String = s.chars().take(max - 1).collect();
    out.push('…');
    out
}

/// Ringkas teks menjadi satu baris pendek (aman untuk log JSONL / ringkasan UI).
pub fn one_line(s: &str, max: usize) -> String {
    let cleaned: String = s
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    let collapsed = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    truncate_chars(&collapsed, max)
}

pub fn escape_html(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 16);
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}

/// Nama file unik di dalam `dir` dengan pola `<stem>.<ext>`, `<stem>-2.<ext>`, dst.
pub fn unique_file_path(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let first = dir.join(format!("{stem}.{ext}"));
    if !first.exists() {
        return first;
    }
    for i in 2..10_000u32 {
        let candidate = dir.join(format!("{stem}-{i}.{ext}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    dir.join(format!("{stem}-{}.{ext}", std::process::id()))
}

pub fn is_safe_file_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 80
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        && !name.contains("..")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escapes_html_special_chars() {
        assert_eq!(
            escape_html(r#"<script>"x" & 'y'</script>"#),
            "&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;"
        );
    }

    #[test]
    fn truncates_on_char_boundaries() {
        assert_eq!(truncate_chars("abcdef", 4), "abc…");
        assert_eq!(truncate_chars("abc", 4), "abc");
        assert_eq!(one_line("  a\n\tb  ", 10), "a b");
    }

    #[test]
    fn rejects_traversal_file_names() {
        assert!(is_safe_file_name("b-20261226-101010"));
        assert!(!is_safe_file_name("../secret"));
        assert!(!is_safe_file_name("a/b"));
        assert!(!is_safe_file_name(""));
    }
}
