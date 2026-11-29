-- Give existing imports a stable course color while preserving sample/custom styling.
UPDATE courses SET
  accent_color = CASE (
    (SELECT count(*) FROM courses AS earlier WHERE earlier.semester_id = courses.semester_id AND earlier.is_sample = 0 AND earlier.id < courses.id) % 4
  ) WHEN 0 THEN '#315F85' WHEN 1 THEN '#406B4C' WHEN 2 THEN '#6F5A8F' ELSE '#B0603A' END,
  icon_background = CASE (
    (SELECT count(*) FROM courses AS earlier WHERE earlier.semester_id = courses.semester_id AND earlier.is_sample = 0 AND earlier.id < courses.id) % 4
  ) WHEN 0 THEN '#dbe6f0' WHEN 1 THEN '#DCECCF' WHEN 2 THEN '#E9E6F1' ELSE '#F6E7D6' END
WHERE is_sample = 0 AND icon = 'courses'
  AND lower(accent_color) = '#315f85' AND lower(icon_background) = '#dbe6f0';
