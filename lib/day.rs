//! Daily boundaries. A new daily starts at 00:00 UTC, the same moment the
//! Fortnite item shop resets.

use chrono::{DateTime, Duration, NaiveDate, Utc};

/// Day 1 of the game. Override with the `LAUNCH_DATE` env var (YYYY-MM-DD).
pub const DEFAULT_LAUNCH_DATE: &str = "2026-12-01";

pub fn launch_date() -> NaiveDate {
    std::env::var("LAUNCH_DATE")
        .ok()
        .and_then(|s| NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d").ok())
        .unwrap_or_else(|| NaiveDate::parse_from_str(DEFAULT_LAUNCH_DATE, "%Y-%m-%d").unwrap())
}

/// The UTC calendar date of the daily that is live at `now`.
pub fn daily_date(now: DateTime<Utc>) -> NaiveDate {
    now.date_naive()
}

/// Day number for a date: launch date is Day 1. Dates before launch give 0.
pub fn day_number(date: NaiveDate, launch: NaiveDate) -> i64 {
    let n = (date - launch).num_days() + 1;
    n.max(0)
}

/// When the next daily starts (next 00:00 UTC after `now`).
pub fn next_reset(now: DateTime<Utc>) -> DateTime<Utc> {
    let tomorrow = now.date_naive() + Duration::days(1);
    tomorrow.and_hms_opt(0, 0, 0).unwrap().and_utc()
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn d(s: &str) -> NaiveDate {
        NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
    }

    #[test]
    fn launch_day_is_day_one() {
        assert_eq!(day_number(d("2026-12-01"), d("2026-12-01")), 1);
        assert_eq!(day_number(d("2026-12-25"), d("2026-12-01")), 25);
        assert_eq!(day_number(d("2026-11-30"), d("2026-12-01")), 0);
    }

    #[test]
    fn day_rolls_over_at_utc_midnight() {
        let late = Utc.with_ymd_and_hms(2026, 12, 1, 23, 59, 59).unwrap();
        let early = Utc.with_ymd_and_hms(2026, 12, 2, 0, 0, 0).unwrap();
        assert_eq!(daily_date(late), d("2026-12-01"));
        assert_eq!(daily_date(early), d("2026-12-02"));
        assert_eq!(next_reset(late), early);
        assert_eq!(next_reset(early), Utc.with_ymd_and_hms(2026, 12, 3, 0, 0, 0).unwrap());
    }
}
