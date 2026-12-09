import React from 'react';
import Layout from '../components/Layout/Layout';
import DigitalIdCard from '../components/Participant/DigitalIdCard';

export default function DigitalIdCardPage() {
  return (
    <Layout title="ID Card Digital Magang">
      <div className="space-y-6 w-full min-w-0">
        <div className="text-center">
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">KARTU IDENTITAS DIGITAL MAGANG</h1>
          <p className="text-xs text-[#A1A1AA] mt-1 max-w-md mx-auto">
            Dilengkapi Dynamic Rotating QR Code berstandar TOTP, Barcode 1D pemindai lapangan, dan verifikasi identitas resmi BPJS Ketenagakerjaan.
          </p>
        </div>
        <DigitalIdCard />
      </div>
    </Layout>
  );
}
