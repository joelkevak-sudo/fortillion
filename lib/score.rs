//! Answer matching and rarity scoring.
//!
//! Matching: a typed answer is normalised (case, accents, punctuation, leading
//! articles, simple plurals) and compared against each valid answer's canonical
//! name and aliases, with a small typo allowance for longer words.
//!
//! Scoring: the seed share counts as `SEED_WEIGHT` imaginary players, blended
//! with real counts, so early days have sensible rarity and real players take
//! over as they arrive. Height = min(30, round(5 * log2(1/p))), at least 1.

pub const SEED_WEIGHT: f64 = 200.0;
pub const MAX_HEIGHT: i32 = 30;

/// Lowercase, fold common accents, keep letters/digits/spaces, collapse
/// whitespace, drop "(...)" notes, spell common abbreviations and number
/// words one way ("dr" = "doctor", "two" = "2") and drop a leading
/// "the", "a" or "an".
pub fn normalise(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut depth = 0u32;
    for ch in raw.trim().chars().flat_map(char::to_lowercase) {
        match ch {
            '(' | '[' => {
                depth += 1;
                continue;
            }
            ')' | ']' => {
                depth = depth.saturating_sub(1);
                if !out.ends_with(' ') {
                    out.push(' ');
                }
                continue;
            }
            _ if depth > 0 => continue,
            _ => {}
        }
        if matches!(ch, '\'' | '’' | '`') {
            continue; // apostrophes vanish: "can't" == "cant"
        }
        let ch = fold(ch);
        if ch.is_alphanumeric() {
            out.push(ch);
        } else if ch == '&' {
            out.push_str(" and ");
        } else if !out.ends_with(' ') {
            out.push(' ');
        }
    }
    let collapsed = out.split_whitespace().map(expand).collect::<Vec<_>>().join(" ");
    for article in ["the ", "a ", "an "] {
        if let Some(rest) = collapsed.strip_prefix(article) {
            if !rest.is_empty() {
                return rest.to_string();
            }
        }
    }
    collapsed
}

/// One spelling for words people write several ways.
fn expand(word: &str) -> &str {
    match word {
        "dr" => "doctor",
        "sgt" => "sergeant",
        "mr" => "mister",
        "st" => "saint",
        "capt" | "cpt" => "captain",
        "versus" | "v" => "vs",
        "n" => "and",
        "zero" => "0",
        "one" => "1",
        "two" => "2",
        "three" => "3",
        "four" => "4",
        "five" => "5",
        "six" => "6",
        "seven" => "7",
        "eight" => "8",
        "nine" => "9",
        "ten" => "10",
        "twenty" => "20",
        "thirty" => "30",
        "fifty" => "50",
        "hundred" => "100",
        "ch" => "chapter",
        "shotty" | "shottie" => "shotgun",
        "nade" => "grenade",
        "nades" => "grenades",
        _ => word,
    }
}

/// Words that only say what kind of thing an answer is ("Floss emote",
/// "Pump shotgun", "Fortnite Festival"). A typed answer and a valid answer
/// also match with these dropped from both, as long as something is left.
const FILLER: &[&str] = &[
    "fortnite", "emote", "emotes", "dance", "skin", "skins", "outfit", "outfits", "character", "item", "items",
    "weapon", "gun", "shotgun", "event", "concert", "mode", "ltm", "location", "poi", "boss", "vehicle", "fish",
    "chapter", "season", "live", "the", "of", "and", "s",
];

fn drop_filler(s: &str) -> String {
    let kept: Vec<&str> = s.split(' ').filter(|w| !FILLER.contains(w)).collect();
    let joined = kept.join(" ");
    if squash(&joined).chars().count() >= 3 {
        joined
    } else {
        s.to_string()
    }
}

fn fold(ch: char) -> char {
    match ch {
        'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' => 'a',
        'ç' => 'c',
        'è' | 'é' | 'ê' | 'ë' => 'e',
        'ì' | 'í' | 'î' | 'ï' => 'i',
        'ñ' => 'n',
        'ò' | 'ó' | 'ô' | 'õ' | 'ö' => 'o',
        'ù' | 'ú' | 'û' | 'ü' => 'u',
        'ý' | 'ÿ' => 'y',
        _ => ch,
    }
}

/// Singular-ish form used as a second comparison key, word by word
/// ("wolves" -> "wolf", "jellies" -> "jelly", "boxes" -> "box", "cats" -> "cat").
fn singular(s: &str) -> String {
    s.split(' ').map(singular_word).collect::<Vec<_>>().join(" ")
}

fn singular_word(w: &str) -> String {
    let n = w.len();
    if n <= 3 || !w.is_ascii() {
        return w.to_string();
    }
    if let Some(stem) = w.strip_suffix("ies") {
        return format!("{stem}y");
    }
    match w {
        "wolves" => return "wolf".into(),
        "knives" => return "knife".into(),
        "thieves" => return "thief".into(),
        "elves" => return "elf".into(),
        _ => {}
    }
    for suf in ["ches", "shes", "xes", "sses", "zes"] {
        if w.ends_with(suf) {
            return w[..n - 2].to_string();
        }
    }
    if w.ends_with('s') && !w.ends_with("ss") && !w.ends_with("us") && !w.ends_with("is") {
        return w[..n - 1].to_string();
    }
    w.to_string()
}

fn levenshtein(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    let mut cur = vec![0; b.len() + 1];
    for i in 1..=a.len() {
        cur[0] = i;
        for j in 1..=b.len() {
            let cost = usize::from(a[i - 1] != b[j - 1]);
            cur[j] = (prev[j] + 1).min(cur[j - 1] + 1).min(prev[j - 1] + cost);
        }
        std::mem::swap(&mut prev, &mut cur);
    }
    prev[b.len()]
}

/// Generous on purpose: under time pressure people mistype a lot.
fn typo_allowance(len: usize) -> usize {
    match len {
        0..=3 => 0,
        4..=5 => 1,
        6..=9 => 2,
        _ => 3,
    }
}

fn squash(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric()).collect()
}

/// How closely `typed` matches `candidate` (both raw). None = no match;
/// Some(0) = exact after normalisation, higher = more typos.
pub fn match_distance(typed: &str, candidate: &str) -> Option<usize> {
    match_distance_within(typed, candidate, usize::MAX)
}

/// Like `match_distance`, with the typo allowance capped at `max_typos`.
pub fn match_distance_within(typed: &str, candidate: &str, max_typos: usize) -> Option<usize> {
    let t = normalise(typed);
    let c = normalise(candidate);
    if t.is_empty() || c.is_empty() {
        return None;
    }
    let exact = compare(&t, &c, max_typos);
    // "floss emote" == "floss", "pump" == "pump shotgun", "festival" == "fortnite festival".
    let (tf, cf) = (drop_filler(&t), drop_filler(&c));
    let loose = if tf != t || cf != c { compare(&tf, &cf, max_typos) } else { None };
    match (exact, loose) {
        (Some(a), Some(b)) => Some(a.min(b)),
        (a, b) => a.or(b),
    }
}

fn compare(t: &str, c: &str, max_typos: usize) -> Option<usize> {
    let (ts, cs) = (singular(t), singular(c));
    if t == c || ts == cs {
        return Some(0);
    }
    // Spacing and hyphens never matter: "pingpong" == "ping pong", "xray" == "x-ray".
    let (tq, cq) = (squash(&ts), squash(&cs));
    if tq == cq || squash(t) == squash(c) {
        return Some(0);
    }
    // Compare both the as-typed and singular forms, so "flos" still finds "floss".
    let d = levenshtein(&tq, &cq).min(levenshtein(&squash(t), &squash(c)));
    // The allowance follows the shorter of the two, so a short word can't
    // stretch to cover a longer name ("concert" is not "bts concert").
    let len = squash(c).chars().count().min(squash(t).chars().count());
    (d <= typo_allowance(len).min(max_typos)).then_some(d + 1)
}

/// A valid answer as stored for a prompt.
#[derive(Debug, Clone)]
pub struct Candidate {
    pub id: i64,
    pub canonical: String,
    pub aliases: Vec<String>,
    /// Bulk-imported (wiki) answers: one typo (two on long names), so a random guess
    /// can't land on an obscure name by accident.
    pub strict: bool,
}

/// Typos allowed on a wiki answer: one, or two on long names (10+ letters).
fn strict_allowance(name: &str) -> usize {
    if squash(&normalise(name)).chars().count() >= 10 {
        2
    } else {
        1
    }
}

/// Seed share given to answers imported from the wiki (see build_prompts.py).
pub const WIKI_SHARE: f64 = 0.001;

/// Best-matching answer id for what the player typed, if any.
pub fn best_match(typed: &str, answers: &[Candidate]) -> Option<i64> {
    answers
        .iter()
        .filter_map(|a| {
            std::iter::once(&a.canonical)
                .chain(a.aliases.iter())
                .filter_map(|name| {
                    match_distance_within(typed, name, if a.strict { strict_allowance(name) } else { usize::MAX })
                })
                .min()
                .map(|d| ((d, a.strict), a.id))
        })
        // Closest wins; on a tie, the hand-written answer beats the wiki one.
        .min_by_key(|(k, _)| *k)
        .map(|(_, id)| id)
}

/// Share of players who gave this answer, blending the seed with real counts.
pub fn share(seed_share: f64, count: i64, players: i64) -> f64 {
    let p = (SEED_WEIGHT * seed_share + count as f64) / (SEED_WEIGHT + players as f64);
    p.clamp(1e-9, 1.0)
}

/// Floors built for a correct answer with share `p`. The most common answer
/// (about 1 in 5 players) builds 5, Common; every halving of the share adds
/// ~3 floors: 5% is Uncommon, 1-2% Rare/Epic, 0.5% Legendary, 0.1% Mythic.
pub fn height(p: f64) -> i32 {
    let h = (5.0 + 2.9 * (0.2 / p).log2()).round() as i32;
    h.clamp(2, MAX_HEIGHT)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cand(id: i64, c: &str, aliases: &[&str]) -> Candidate {
        Candidate { id, canonical: c.into(), aliases: aliases.iter().map(|s| s.to_string()).collect(), strict: false }
    }

    #[test]
    fn normalises() {
        assert_eq!(normalise("  The Pokémon!! "), "pokemon");
        assert_eq!(normalise("Salt & Pepper"), "salt and pepper");
        assert_eq!(normalise("A"), "a");
    }

    #[test]
    fn matches_with_plurals_apostrophes_and_typos() {
        assert_eq!(match_distance("Elephants", "elephant"), Some(0));
        assert_eq!(match_distance("cant stop", "Can't Stop"), Some(0));
        assert_eq!(match_distance("hippopotamas", "hippopotamus"), Some(2));
        assert_eq!(match_distance("cat", "car"), None); // 3-letter words must be exact
        assert_eq!(match_distance("pingpong", "ping pong"), Some(0));
        assert_eq!(match_distance("tilted towrs", "Tilted Towers"), Some(2));
        assert_eq!(match_distance("pleasent prak", "pleasant park"), Some(4));
        assert_eq!(match_distance("drift", "floss"), None);
        assert_eq!(match_distance("flos", "Floss"), Some(2));
        assert_eq!(match_distance("orange justis", "Orange Justice"), Some(3));
        assert_eq!(match_distance("", "cat"), None);
    }

    #[test]
    fn picks_closest_answer() {
        let answers = vec![cand(1, "sloth", &[]), cand(2, "slug", &["sea slug"]), cand(3, "elephant", &["elephants"])];
        assert_eq!(best_match("sloth", &answers), Some(1));
        assert_eq!(best_match("Sea Slugs", &answers), Some(2));
        assert_eq!(best_match("elefant", &answers), Some(3));
        assert_eq!(best_match("kangaroo", &answers), None);
    }

    #[test]
    fn scoring_curve() {
        assert_eq!(height(0.2), 5); // the top answer: Common
        assert_eq!(height(0.1), 8); // Uncommon
        assert_eq!(height(0.02), 15); // Rare
        assert_eq!(height(0.01), 18); // Epic
        assert_eq!(height(0.004), 21); // Legendary
        assert_eq!(height(0.001), 27); // Mythic
        assert_eq!(height(0.0001), 30);
        assert_eq!(height(0.9), 2);
        // real players pull the seed toward reality: nobody else said it in 800 players
        assert!(height(share(0.10, 0, 800)) > height(share(0.10, 0, 0)));
    }

    #[test]
    fn generous_forms() {
        assert_eq!(match_distance("floss emote", "Floss"), Some(0));
        assert_eq!(match_distance("pump", "Pump Shotgun"), Some(0));
        assert_eq!(match_distance("festival", "Fortnite Festival"), Some(0));
        assert_eq!(match_distance("Pump Shotgun", "Pump Shotgun (Chapter 1)"), Some(0));
        assert_eq!(match_distance("dr doom", "Doctor Doom"), Some(0));
        assert_eq!(match_distance("sgt winter", "Sergeant Winter"), Some(0));
        assert_eq!(match_distance("chapter two finale", "Chapter 2 finale"), Some(0));
        assert_eq!(match_distance("wolves", "wolf"), Some(0));
        assert_eq!(match_distance("jellies", "jelly"), Some(0));
        assert_eq!(match_distance("boogie bombs", "Boogie Bomb"), Some(0));
        assert_eq!(match_distance("tac shotty", "tac shotgun"), Some(0));
        // filler words alone never match anything
        assert_eq!(match_distance("emote", "Floss"), None);
        assert_eq!(match_distance("fortnite", "Fortnite Festival"), None);
        // a short word can't stretch to cover a longer name
        assert_eq!(match_distance("concert", "BTS concert"), None);
        assert_eq!(match_distance("nick eh thirty", "NickEh30"), Some(0));
    }

    #[test]
    fn wiki_answers_need_near_exact_typing() {
        let mut wiki = cand(9, "Tsunami", &[]);
        wiki.strict = true;
        let answers = vec![cand(1, "floss", &[]), wiki];
        assert_eq!(best_match("tsunami", &answers), Some(9));
        assert_eq!(best_match("tsunmi", &answers), Some(9)); // one typo is fine
        assert_eq!(best_match("tsnmi", &answers), None); // two is not
    }

}
