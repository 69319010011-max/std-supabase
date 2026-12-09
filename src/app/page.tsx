'use client';

import { useEffect, useState, useCallback } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, type Student } from '@/lib/supabase';
import { compressImageToBlob } from '@/lib/imageUtils';

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [sname, setSname] = useState('');
  const [phone, setPhone] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Delete confirm state
  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null);

  // Print ID card state
  const [printingStudent, setPrintingStudent] = useState<Student | null>(null);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: fetchError } = await supabase
      .from('student')
      .select('*')
      .order('sid', { ascending: true });

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setStudents(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;

    let active = true;
    const load = async () => {
      const { data, error: fetchError } = await supabase
        .from('student')
        .select('*')
        .order('sid', { ascending: true });

      if (!active) return;
      if (fetchError) {
        setError(fetchError.message);
      } else {
        setStudents(data ?? []);
      }
      setLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, [session]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: loginEmail.trim(),
      password: loginPassword,
    });

    if (signInError) {
      setLoginError(signInError.message);
    }
    setLoggingIn(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setStudents([]);
  };

  const openAddModal = () => {
    setEditingStudent(null);
    setSname('');
    setPhone('');
    setImage(null);
    setImageBlob(null);
    setIsModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingStudent(student);
    setSname(student.sname);
    setPhone(student.Phone);
    setImage(student.image ?? null);
    setImageBlob(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingStudent(null);
    setSname('');
    setPhone('');
    setImage(null);
    setImageBlob(null);
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressing(true);
    setError(null);
    try {
      const compressedBlob = await compressImageToBlob(file, 800);
      setImageBlob(compressedBlob);
      setImage(URL.createObjectURL(compressedBlob));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการลดขนาดรูปภาพ');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sname.trim() || !phone.trim()) return;

    setSubmitting(true);
    setError(null);

    let finalImageUrl: string | null = image;

    if (imageBlob) {
      const fileName = `student-${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('student-images')
        .upload(fileName, imageBlob, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadError) {
        setError(`อัปโหลดรูปภาพไม่สำเร็จ: ${uploadError.message}`);
        setSubmitting(false);
        return;
      }

      const { data: publicUrlData } = supabase.storage
        .from('student-images')
        .getPublicUrl(fileName);

      finalImageUrl = publicUrlData.publicUrl;
    }

    if (editingStudent) {
      const { error: updateError } = await supabase
        .from('student')
        .update({ sname: sname.trim(), Phone: phone.trim(), image: finalImageUrl })
        .eq('sid', editingStudent.sid);

      if (updateError) {
        setError(updateError.message);
      } else {
        closeModal();
        await fetchStudents();
      }
    } else {
      const { error: insertError } = await supabase
        .from('student')
        .insert([{ sname: sname.trim(), Phone: phone.trim(), image: finalImageUrl }]);

      if (insertError) {
        setError(insertError.message);
      } else {
        closeModal();
        await fetchStudents();
      }
    }
    setSubmitting(false);
  };

  const handleDelete = async () => {
    if (!deletingStudent) return;
    setSubmitting(true);
    setError(null);

    const { error: deleteError } = await supabase
      .from('student')
      .delete()
      .eq('sid', deletingStudent.sid);

    if (deleteError) {
      setError(deleteError.message);
    } else {
      setDeletingStudent(null);
      await fetchStudents();
    }
    setSubmitting(false);
  };

  const filteredStudents = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.sname.toLowerCase().includes(q) ||
      s.Phone.toLowerCase().includes(q) ||
      String(s.sid).includes(q)
    );
  });

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-500 text-sm">
        กำลังตรวจสอบสถานะการเข้าสู่ระบบ...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <div className="bg-[#1e3a8a] text-white shadow-sm">
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
            <img
              src="logo-rytc.png"
              alt="โลโก้วิทยาลัยเทคนิคระยอง"
              className="h-10 w-10 rounded-full bg-white object-contain p-0.5 border border-amber-400"
            />
            <div>
              <h1 className="text-base font-bold leading-tight">วิทยาลัยเทคนิคระยอง</h1>
              <p className="text-xs text-blue-100">ระบบจัดการข้อมูลนักศึกษา (Student CRUD)</p>
            </div>
          </div>
          <div className="h-1 bg-[#dc2626]" />
        </div>
        <div className="flex-1 flex items-center justify-center px-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-6 text-center">
              <h2 className="text-xl font-bold text-[#1e3a8a]">เข้าสู่ระบบ</h2>
              <p className="text-xs text-slate-500 mt-1">
                กรุณาเข้าสู่ระบบเพื่อจัดการข้อมูลนักศึกษา
              </p>
            </div>
            {loginError && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {loginError}
              </div>
            )}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  อีเมล
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="example@technicrayong.ac.th"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1e3a8a] focus:outline-none focus:ring-2 focus:ring-blue-200"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  รหัสผ่าน
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1e3a8a] focus:outline-none focus:ring-2 focus:ring-blue-200"
                />
              </div>
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full rounded-lg bg-[#1e3a8a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition cursor-pointer"
              >
                {loggingIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top College Banner */}
      <div className="bg-[#1e3a8a] text-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="logo-rytc.png"
              alt="โลโก้วิทยาลัยเทคนิคระยอง"
              className="h-11 w-11 rounded-full bg-white object-contain p-0.5 border border-amber-400 shrink-0"
            />
            <div>
              <h1 className="text-lg sm:text-xl font-bold leading-tight">
                วิทยาลัยเทคนิคระยอง — ระบบจัดการข้อมูลนักศึกษา
              </h1>
              <p className="text-xs text-blue-100 mt-0.5">
                ผู้ใช้งาน: <span className="font-medium text-white">{session.user.email}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={openAddModal}
              className="inline-flex items-center justify-center rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-700 transition cursor-pointer"
            >
              + เพิ่มนักศึกษา
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center justify-center rounded-lg border border-blue-300/40 bg-blue-900/40 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900/70 transition cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
        <div className="h-1.5 bg-[#dc2626]" />
      </div>

      <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8">

        {/* Search & Refresh */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาด้วยรหัส, ชื่อ-นามสกุล หรือเบอร์โทร..."
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <button
            onClick={fetchStudents}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'กำลังโหลด...' : 'รีเฟรช'}
          </button>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <strong>เกิดข้อผิดพลาด:</strong> {error}
          </div>
        )}

        {/* Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-[#1e3a8a]/10 text-[#1e3a8a]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold w-20">รหัส (sid)</th>
                  <th className="px-4 py-3 text-left font-semibold w-20">รูปภาพ</th>
                  <th className="px-4 py-3 text-left font-semibold">ชื่อ-นามสกุล (sname)</th>
                  <th className="px-4 py-3 text-left font-semibold">เบอร์โทร (Phone)</th>
                  <th className="px-4 py-3 text-right font-semibold w-40">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      กำลังโหลดข้อมูล...
                    </td>
                  </tr>
                ) : filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      ไม่พบข้อมูลนักศึกษา
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((student) => (
                    <tr key={student.sid} className="hover:bg-slate-50 transition">
                      <td className="px-4 py-3 font-medium text-slate-700">#{student.sid}</td>
                      <td className="px-4 py-3">
                        {student.image ? (
                          <img
                            src={student.image}
                            alt={student.sname}
                            className="h-10 w-10 rounded-full object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                            ไม่มี
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-900">{student.sname}</td>
                      <td className="px-4 py-3 text-slate-600">{student.Phone}</td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => openEditModal(student)}
                          className="rounded-md bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-100 transition cursor-pointer"
                        >
                          แก้ไข
                        </button>
                        <button
                          onClick={() => setDeletingStudent(student)}
                          className="rounded-md bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 transition cursor-pointer"
                        >
                          ลบ
                        </button>
                        <button
                          onClick={() => setPrintingStudent(student)}
                          title="พิมพ์บัตรนักเรียน"
                          aria-label="พิมพ์บัตรนักเรียน"
                          className="inline-flex items-center justify-center rounded-md bg-blue-50 p-1.5 text-blue-700 hover:bg-blue-100 transition cursor-pointer align-middle"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="h-4 w-4"
                          >
                            <polyline points="6 9 6 2 18 2 18 9" />
                            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                            <rect width="12" height="8" x="6" y="14" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {editingStudent ? `แก้ไขข้อมูลนักศึกษา #${editingStudent.sid}` : 'เพิ่มนักศึกษาใหม่'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  ชื่อ-นามสกุล <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={sname}
                  onChange={(e) => setSname(e.target.value)}
                  placeholder="เช่น นายสมชาย ใจดี"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  เบอร์โทรศัพท์ <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="เช่น 081-234-5678"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  รูปภาพ (บีบอัดอัตโนมัติไม่เกิน 800 KB)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  disabled={compressing}
                  className="w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                />
                {compressing && (
                  <p className="text-xs text-indigo-600 mt-1">กำลังลดขนาดรูปภาพ...</p>
                )}
                {image && (
                  <div className="mt-3 flex items-center gap-3">
                    <img
                      src={image}
                      alt="Preview"
                      className="h-16 w-16 rounded-lg object-cover border border-slate-200"
                    />
                    <div className="text-xs text-slate-500">
                      {imageBlob && <p>ขนาด: {(imageBlob.size / 1024).toFixed(1)} KB</p>}
                      <button
                        type="button"
                        onClick={() => {
                          setImage(null);
                          setImageBlob(null);
                        }}
                        className="text-red-600 hover:underline mt-1 cursor-pointer"
                      >
                        ลบรูปภาพ
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#1e3a8a] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deletingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-2">ยืนยันการลบข้อมูล</h2>
            <p className="text-sm text-slate-600 mb-6">
              คุณต้องการลบข้อมูลของ <strong>{deletingStudent.sname}</strong> (#{deletingStudent.sid}) ใช่หรือไม่?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingStudent(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'กำลังลบ...' : 'ยืนยันลบ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Student ID Card Modal (CR80: 85.6mm x 53.98mm) */}
      {printingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-1">ตัวอย่างบัตรนักเรียน</h2>
            <p className="text-xs text-slate-500 mb-4">
              ขนาดมาตรฐานบัตรพลาสติก / ATM (85.6 mm × 53.98 mm)
            </p>

            {/* CR80 Card */}
            <div className="flex justify-center my-4">
              <div
                id="student-id-card-print"
                style={{ width: '85.6mm', height: '53.98mm' }}
                className="relative overflow-hidden rounded-lg border border-slate-300 bg-white shadow-md flex flex-col justify-between select-none"
              >
                {/* Header: Blue + Red stripe */}
                <div>
                  <div className="bg-[#1e3a8a] px-3 py-1.5 flex items-center gap-2">
                    <div className="h-7 w-7 rounded-full bg-white flex items-center justify-center overflow-hidden shrink-0 border border-amber-400">
                      <img
                        src="logo-rytc.png"
                        alt="โลโก้วิทยาลัยเทคนิคระยอง"
                        className="h-full w-full object-contain"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                    <div className="leading-tight">
                      <p className="text-[11px] font-bold text-white tracking-wide">
                        วิทยาลัยเทคนิคระยอง
                      </p>
                      <p className="text-[7px] text-blue-100 uppercase tracking-wider">
                        Rayong Technical College
                      </p>
                    </div>
                  </div>
                  <div className="h-1 bg-[#dc2626]" />
                </div>

                {/* Body: Photo + Details */}
                <div className="flex-1 px-3 py-2 flex items-center gap-3 bg-white">
                  <div className="w-[21mm] h-[26mm] rounded border border-slate-300 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                    {printingStudent.image ? (
                      <img
                        src={printingStudent.image}
                        alt={printingStudent.sname}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-[8px] text-slate-400 text-center px-1">
                        ไม่มีรูปภาพ
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1 text-[9.5px] text-slate-800">
                    <div>
                      <span className="font-semibold text-[#1e3a8a]">รหัสนักเรียน: </span>
                      <span className="font-bold">{String(printingStudent.sid).padStart(4, '0')}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#1e3a8a]">ชื่อ-สกุล: </span>
                      <span className="font-medium break-words">{printingStudent.sname}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#1e3a8a]">เบอร์โทร: </span>
                      <span>{printingStudent.Phone}</span>
                    </div>
                  </div>
                </div>

                {/* Bottom dual-tone accent bar */}
                <div className="flex h-1.5">
                  <div className="w-2/3 bg-[#1e3a8a]" />
                  <div className="w-1/3 bg-[#dc2626]" />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setPrintingStudent(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ปิด
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg bg-[#1e3a8a] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                พิมพ์บัตร (Print)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
