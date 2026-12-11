// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_init.sql';
import m0001 from './0001_calendar_events.sql';
import m0002 from './0002_generic_ids.sql';
import m0003 from './0003_semester_dates.sql';
import m0004 from './0004_settings.sql';
import m0005 from './0005_files.sql';
import m0006 from './0006_shallow_ogun.sql';
import m0007 from './0007_files_and_event_reminders.sql';
import m0008 from './0008_grading.sql';
import m0009 from './0009_grade_target.sql';
import m0010 from './0010_course_colors.sql';
import m0011 from './0011_grade_entries.sql';
import m0012 from './0012_notifications.sql';
import m0013 from './0013_drop_samples_and_review_fields.sql';
import m0014 from './0014_review_removed_due_notifications.sql';
import m0015 from './0015_student_id.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008,
m0009,
m0010,
m0011,
m0012,
m0013,
m0014,
m0015
    }
  }
  