import React from 'react';
import Layout from '../components/Layout/Layout';
import MenteeAttendance from '../components/Coordinator/MenteeAttendance';

export default function MenteeAttendancePage() {
  return (
    <Layout title="Absensi Anak Didik">
      <MenteeAttendance />
    </Layout>
  );
}
