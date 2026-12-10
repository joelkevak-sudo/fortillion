-- Schedules a year of days starting at the launch date (psql variable :launch, YYYY-MM-DD).
INSERT INTO daily_sets (day, day_number)
SELECT (:'launch'::date + n), n + 1
FROM generate_series(0, 364) AS n
ON CONFLICT (day) DO NOTHING;
