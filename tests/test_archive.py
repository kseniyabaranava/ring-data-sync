import contextlib
import io
from pathlib import Path
import tempfile
import unittest

from scripts.map_archive import main, map_activity


class Archive(unittest.TestCase):
    def test_only_allowlisted_values_leave_converter(self):
        data = io.StringIO('score;notes;day;steps\n70;"ignored;field";2024-02-29;0\n'
                           ';;2024-02-28;123\n1;;2024-02-30;9\n1;;2024-02-27;=1\n'
                           '101;;2024-02-26;0\n;;2024-02-25;\nshort\n')
        output = io.StringIO()
        self.assertEqual(map_activity(data, output), (2, 5))
        self.assertEqual(output.getvalue().splitlines()[1:],
                         ['2024-02-29\t0\t70\t\t', '2024-02-28\t123\t\t\t'])

    def test_bad_header_and_existing_file_fail_closed(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / 'dailyactivity.csv'
            target = Path(folder) / 'days.tsv'
            log = io.StringIO()
            with contextlib.redirect_stderr(log), contextlib.redirect_stdout(log):
                source.write_text('day;steps;score;score\n')
                self.assertEqual(main([source, target]), 1)
                self.assertFalse(target.exists())
                source.write_text('\ufeffday;steps;score\n2024-02-29;123456;45\n')
                self.assertEqual(main([source, target]), 0)
                self.assertEqual(target.stat().st_mode & 0o077, 0)
                self.assertEqual(main([source, target]), 1)
                self.assertIn('123456', target.read_text())
            self.assertNotIn('123456', log.getvalue())
