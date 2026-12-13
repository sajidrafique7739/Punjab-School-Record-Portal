import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

initializeApp();
const db = getFirestore();
const region = 'asia-south1';
async function sendNotice(recipientUid: string, schoolId: string, title: string, message: string, type: string, relatedId: string) {
  await db.collection('notifications').add({ recipientUid, schoolId, title, message, type, relatedId, isRead: false, createdAt: FieldValue.serverTimestamp() });
}

type CallableContext = { auth?: { uid: string } };
function requireUid(request: CallableContext): string {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'لاگ اِن ضروری ہے۔');
  return request.auth.uid;
}
async function requireSuperAdmin(uid: string) {
  const snap = await db.doc(`users/${uid}`).get();
  const p = snap.data();
  if (!snap.exists || p?.active !== true || p?.role !== 'super_admin') {
    throw new HttpsError('permission-denied', 'صرف فعال Super Admin یہ کارروائی کر سکتا ہے۔');
  }
}
function cleanText(value: unknown, field: string, max = 160): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw new HttpsError('invalid-argument', `${field} درست درج کریں۔`);
  }
  return value.trim();
}
function audit(uid: string, action: string, entityType: string, entityId: string, extra: Record<string, unknown> = {}) {
  return db.collection('auditLogs').doc().set({
    actorUid: uid, actorRole: 'super_admin', action, entityType, entityId,
    ...extra, createdAt: FieldValue.serverTimestamp()
  });
}

// Create safe default registration settings once, through a trusted server function.
// Security Rules cannot create Firestore documents; this callable is restricted to Super Admins.
export const initializeRegistrationSettings = onCall({ region }, async (request) => {
  const uid = requireUid(request); await requireSuperAdmin(uid);
  const ref = db.doc('systemSettings/registration');
  let created = false;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      tx.create(ref, {
        registrationEnabled: false,
        signupButtonVisible: false,
        approvalRequired: true,
        updatedBy: uid,
        updatedAt: FieldValue.serverTimestamp()
      });
      const logRef = db.collection('auditLogs').doc();
      tx.create(logRef, {
        actorUid: uid, actorRole: 'super_admin', action: 'registration_settings_initialized',
        entityType: 'systemSettings', entityId: 'registration',
        after: { registrationEnabled: false, signupButtonVisible: false, approvalRequired: true },
        createdAt: FieldValue.serverTimestamp()
      });
      created = true;
    }
  });
  return { created, registrationEnabled: false, signupButtonVisible: false, approvalRequired: true };
});

// Public, read-only registration flags. No private admin settings are exposed.
export const getPublicRegistrationSettings = onCall({ region }, async () => {
  const snap = await db.doc('systemSettings/registration').get();
  const d = snap.data() ?? {};
  return { signupButtonVisible: d.signupButtonVisible === true, registrationEnabled: d.registrationEnabled === true };
});

// Public signup is accepted only when the authoritative server setting is ON.
export const submitSchoolApplication = onCall({ region }, async (request) => {
  const d = request.data ?? {};
  const schoolName = cleanText(d.schoolName, 'اسکول کا نام');
  const emisCode = cleanText(d.emisCode, 'EMIS کوڈ', 32);
  const district = cleanText(d.district, 'ضلع', 80);
  const tehsil = cleanText(d.tehsil, 'تحصیل', 80);
  const applicantName = cleanText(d.applicantName, 'درخواست گزار کا نام');
  const applicantEmail = cleanText(d.applicantEmail, 'ای میل', 160).toLowerCase();
  const phone = cleanText(d.phone, 'فون نمبر', 32);
  const settingsRef = db.doc('systemSettings/registration');
  const appRef = db.collection('schoolApplications').doc();
  await db.runTransaction(async (tx) => {
    const settings = await tx.get(settingsRef);
    const config = settings.data();
    if (config?.registrationEnabled !== true) throw new HttpsError('failed-precondition', 'اس وقت اسکول رجسٹریشن بند ہے۔');
    if (config?.signupButtonVisible !== true) throw new HttpsError('failed-precondition', 'اس وقت آن لائن رجسٹریشن دستیاب نہیں۔');
    const duplicateApps = await tx.get(db.collection('schoolApplications').where('emisCode', '==', emisCode).limit(10));
    const duplicateSchools = await tx.get(db.collection('schools').where('emisCode', '==', emisCode).limit(1));
    if (!duplicateSchools.empty || duplicateApps.docs.some(doc => ['pending', 'approved'].includes(String(doc.data().status ?? doc.data().applicationStatus)))) {
      throw new HttpsError('already-exists', 'اس EMIS کوڈ کا ریکارڈ یا درخواست پہلے سے موجود ہے۔');
    }
    tx.create(appRef, {
      schoolName, emisCode, district, tehsil, applicantName, applicantEmail, phone,
      status: 'pending', applicationStatus: 'pending', createdAt: FieldValue.serverTimestamp()
    });
  });
  return { applicationId: appRef.id, status: 'pending' };
});

export const reviewSchoolApplication = onCall({ region }, async (request) => {
  const uid = requireUid(request); await requireSuperAdmin(uid);
  const applicationId = cleanText(request.data?.applicationId, 'درخواست شناخت', 128);
  const decision = request.data?.decision;
  if (decision !== 'approved' && decision !== 'rejected') throw new HttpsError('invalid-argument', 'فیصلہ approved یا rejected ہونا چاہیے۔');
  const note = typeof request.data?.reviewNote === 'string' ? request.data.reviewNote.trim().slice(0, 500) : '';
  const appRef = db.doc(`schoolApplications/${applicationId}`);
  const schoolRef = db.collection('schools').doc();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(appRef);
    if (!snap.exists) throw new HttpsError('not-found', 'درخواست نہیں ملی۔');
    const a = snap.data()!;
    if ((a.status ?? a.applicationStatus) !== 'pending') throw new HttpsError('failed-precondition', 'یہ درخواست پہلے ہی دیکھی جا چکی ہے۔');
    if (decision === 'approved') {
      tx.create(schoolRef, {
        emisCode: a.emisCode, name: a.schoolName, district: a.district, tehsil: a.tehsil,
        status: 'active', applicationStatus: 'approved', createdAt: FieldValue.serverTimestamp(),
        createdBy: uid, approvedAt: FieldValue.serverTimestamp(), approvedBy: uid
      });
      tx.update(appRef, { status: 'approved', applicationStatus: 'approved', schoolId: schoolRef.id, reviewedBy: uid, reviewedAt: FieldValue.serverTimestamp(), reviewNote: note });
    } else {
      tx.update(appRef, { status: 'rejected', applicationStatus: 'rejected', reviewedBy: uid, reviewedAt: FieldValue.serverTimestamp(), reviewNote: note });
    }
    const logRef = db.collection('auditLogs').doc();
    tx.create(logRef, { actorUid: uid, actorRole: 'super_admin', action: `school_application_${decision}`, entityType: 'schoolApplication', entityId: applicationId, schoolId: decision === 'approved' ? schoolRef.id : null, reviewNote: note, createdAt: FieldValue.serverTimestamp() });
  });
  return { status: decision, schoolId: decision === 'approved' ? schoolRef.id : null };
});

export const setSchoolStatus = onCall({ region }, async (request) => {
  const uid = requireUid(request); await requireSuperAdmin(uid);
  const schoolId = cleanText(request.data?.schoolId, 'اسکول شناخت', 128);
  const status = request.data?.status;
  if (status !== 'active' && status !== 'suspended') throw new HttpsError('invalid-argument', 'اسکول کی حیثیت درست نہیں۔');
  const ref = db.doc(`schools/${schoolId}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'اسکول نہیں ملا۔');
    tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    const logRef = db.collection('auditLogs').doc();
    tx.create(logRef, { actorUid: uid, actorRole: 'super_admin', action: status === 'suspended' ? 'school_suspended' : 'school_reactivated', entityType: 'school', entityId: schoolId, createdAt: FieldValue.serverTimestamp() });
  });
  return { schoolId, status };
});

export const updateRegistrationSettings = onCall({ region }, async (request) => {
  const uid = requireUid(request); await requireSuperAdmin(uid);
  const { registrationEnabled, signupButtonVisible, approvalRequired } = request.data ?? {};
  if (![registrationEnabled, signupButtonVisible, approvalRequired].every(v => typeof v === 'boolean')) {
    throw new HttpsError('invalid-argument', 'تمام رجسٹریشن سیٹنگز true یا false ہونی چاہئیں۔');
  }
  const ref = db.doc('systemSettings/registration');
  await db.runTransaction(async (tx) => {
    const old = await tx.get(ref);
    tx.set(ref, { registrationEnabled, signupButtonVisible, approvalRequired, updatedBy: uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    const logRef = db.collection('auditLogs').doc();
    tx.create(logRef, { actorUid: uid, actorRole: 'super_admin', action: 'registration_settings_updated', entityType: 'systemSettings', entityId: 'registration', before: old.data() ?? null, after: { registrationEnabled, signupButtonVisible, approvalRequired }, createdAt: FieldValue.serverTimestamp() });
  });
  return { registrationEnabled, signupButtonVisible, approvalRequired };
});


async function requireSchoolAdmin(uid: string, schoolId: string) {
  const snap = await db.doc(`users/${uid}`).get();
  const p = snap.data();
  if (!snap.exists || p?.active !== true || p?.role !== 'school_admin' || p?.schoolId !== schoolId) {
    throw new HttpsError('permission-denied', 'صرف متعلقہ اسکول کا فعال School Admin یہ کارروائی کر سکتا ہے۔');
  }
}

export const softDeleteStudent = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const studentId = cleanText(request.data?.studentId, 'Student ID', 128);
  const studentRef = db.doc(`students/${studentId}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(studentRef);
    if (!snap.exists) throw new HttpsError('not-found', 'طالب علم کا ریکارڈ نہیں ملا۔');
    const student = snap.data()!;
    const schoolId = cleanText(student.schoolId, 'School ID', 128);
    await requireSchoolAdmin(uid, schoolId);
    if (student.status === 'deleted') throw new HttpsError('failed-precondition', 'یہ ریکارڈ پہلے ہی Recycle Bin میں ہے۔');
    const archiveRef = db.doc(`deletedStudents/${studentId}`);
    const existingArchive = await tx.get(archiveRef);
    if (existingArchive.exists) throw new HttpsError('already-exists', 'اس طالب علم کا محفوظ شدہ ریکارڈ پہلے سے موجود ہے۔');
    const reason = typeof request.data?.reason === 'string' ? request.data.reason.trim().slice(0, 300) : '';
    tx.create(archiveRef, { schoolId, studentId, snapshot: student, deletedAt: FieldValue.serverTimestamp(), deletedBy: uid, reason, restoreStatus: 'deleted' });
    tx.update(studentRef, { status: 'deleted', deletedAt: FieldValue.serverTimestamp(), deletedBy: uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    tx.create(db.collection('studentHistory').doc(), { schoolId, studentId, eventType: 'soft_deleted', eventDate: FieldValue.serverTimestamp(), reason, actorUid: uid });
    tx.create(db.collection('auditLogs').doc(), { actorUid: uid, actorRole: 'school_admin', schoolId, action: 'student_soft_deleted', entityType: 'student', entityId: studentId, createdAt: FieldValue.serverTimestamp() });
  });
  return { studentId, status: 'deleted' };
});

export const restoreStudent = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const studentId = cleanText(request.data?.studentId, 'Student ID', 128);
  const studentRef = db.doc(`students/${studentId}`);
  const archiveRef = db.doc(`deletedStudents/${studentId}`);
  await db.runTransaction(async (tx) => {
    const [studentSnap, archiveSnap] = await Promise.all([tx.get(studentRef), tx.get(archiveRef)]);
    if (!studentSnap.exists || !archiveSnap.exists) throw new HttpsError('not-found', 'بحالی کے لیے محفوظ شدہ ریکارڈ نہیں ملا۔');
    const archived = archiveSnap.data()!;
    const schoolId = cleanText(archived.schoolId, 'School ID', 128);
    await requireSchoolAdmin(uid, schoolId);
    if (studentSnap.data()?.schoolId !== schoolId) throw new HttpsError('permission-denied', 'ریکارڈ اسکول کی حد سے باہر ہے۔');
    const snapshot = archived.snapshot as Record<string, unknown>;
    tx.update(studentRef, { ...snapshot, status: 'active', restoredAt: FieldValue.serverTimestamp(), restoredBy: uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    tx.delete(archiveRef);
    tx.create(db.collection('studentHistory').doc(), { schoolId, studentId, eventType: 'restored', eventDate: FieldValue.serverTimestamp(), actorUid: uid });
    tx.create(db.collection('auditLogs').doc(), { actorUid: uid, actorRole: 'school_admin', schoolId, action: 'student_restored', entityType: 'student', entityId: studentId, createdAt: FieldValue.serverTimestamp() });
  });
  return { studentId, status: 'active' };
});


// School-scoped teacher profile changes are server-validated and recorded in service history.
export const updateTeacherRecord = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const teacherId = cleanText(request.data?.teacherId, 'Teacher ID', 128);
  const updates = request.data?.updates;
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) throw new HttpsError('invalid-argument', 'ترمیمی معلومات درست نہیں۔');
  const allowed = ['name','cnic','personalNo','mobile','email','designation','category','bps','qualification','status'];
  const patch: Record<string, string> = {};
  for (const key of allowed) if (key in updates) {
    const value = updates[key];
    if (typeof value !== 'string' || value.length > 200) throw new HttpsError('invalid-argument', `${key} کی قدر درست نہیں۔`);
    patch[key] = value.trim();
  }
  if (!patch.name || !patch.designation) throw new HttpsError('invalid-argument', 'نام اور عہدہ لازمی ہیں۔');
  const ref = db.doc(`teachers/${teacherId}`);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'استاد کا ریکارڈ نہیں ملا۔');
    const old = snap.data()!;
    const schoolId = cleanText(old.schoolId, 'School ID', 128);
    const admin = await db.doc(`users/${uid}`).get();
    const profile = admin.data();
    if (!admin.exists || profile?.active !== true || profile?.role !== 'school_admin' || profile?.schoolId !== schoolId) throw new HttpsError('permission-denied', 'صرف اسی اسکول کا فعال School Admin ترمیم کر سکتا ہے۔');
    if (patch.cnic) {
      const duplicate = await tx.get(db.collection('teachers').where('schoolId','==',schoolId).where('cnic','==',patch.cnic).limit(2));
      if (duplicate.docs.some(d => d.id !== teacherId)) throw new HttpsError('already-exists','یہ CNIC کسی دوسرے استاد کے ریکارڈ میں موجود ہے۔');
    }
    tx.update(ref, { ...patch, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    const history = db.collection('teacherServiceHistory').doc();
    tx.create(history, { schoolId, teacherId, eventType: 'profile_updated', before: old, changes: patch, actorUid: uid, eventAt: FieldValue.serverTimestamp() });
    const log = db.collection('auditLogs').doc();
    tx.create(log, { actorUid: uid, actorRole: 'school_admin', schoolId, action: 'teacher_profile_updated', entityType: 'teacher', entityId: teacherId, createdAt: FieldValue.serverTimestamp() });
  });
  return { teacherId, status: 'updated' };
});

export const reviewTeacherCorrectionRequest = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const requestId = cleanText(request.data?.requestId, 'درخواست شناخت', 128);
  const decision = request.data?.decision;
  const note = typeof request.data?.note === 'string' ? request.data.note.trim().slice(0, 500) : '';
  if (decision !== 'approved' && decision !== 'rejected') throw new HttpsError('invalid-argument', 'فیصلہ منظور یا مسترد ہونا چاہیے۔');
  const requestRef = db.doc(`teacherCorrectionRequests/${requestId}`);
  let notifyTeacherId = ''; let notifySchoolId = '';
  await db.runTransaction(async tx => {
    const reqSnap = await tx.get(requestRef);
    if (!reqSnap.exists) throw new HttpsError('not-found', 'اصلاح کی درخواست نہیں ملی۔');
    const correction = reqSnap.data()!;
    notifyTeacherId = String(correction.teacherId); notifySchoolId = String(correction.schoolId);
    const adminSnap = await tx.get(db.doc(`users/${uid}`));
    const admin = adminSnap.data();
    if (!adminSnap.exists || admin?.active !== true || admin?.role !== 'school_admin' || admin?.schoolId !== correction.schoolId) {
      throw new HttpsError('permission-denied', 'صرف اسی اسکول کا فعال School Admin فیصلہ کر سکتا ہے۔');
    }
    if (correction.status !== 'pending') throw new HttpsError('failed-precondition', 'اس درخواست پر پہلے ہی فیصلہ ہو چکا ہے۔');
    const teacherRef = db.doc(`teachers/${correction.teacherId}`);
    const teacherSnap = await tx.get(teacherRef);
    if (!teacherSnap.exists || teacherSnap.data()?.schoolId !== correction.schoolId) throw new HttpsError('failed-precondition', 'متعلقہ استاد کا ریکارڈ دستیاب نہیں۔');
    const allowed = ['name','cnic','personalNo','mobile','email','designation','category','bps','qualification'];
    if (decision === 'approved') {
      if (!allowed.includes(String(correction.field))) throw new HttpsError('failed-precondition', 'درخواست میں فیلڈ قابلِ ترمیم نہیں۔');
      const value = cleanText(correction.requestedValue, 'درست معلومات', 500);
      if (correction.field === 'cnic') {
        const duplicates = await tx.get(db.collection('teachers').where('schoolId','==',correction.schoolId).where('cnic','==',value).limit(2));
        if (duplicates.docs.some(d => d.id !== correction.teacherId)) throw new HttpsError('already-exists', 'یہ CNIC کسی دوسرے استاد کے ریکارڈ میں موجود ہے۔');
      }
      const before = String(teacherSnap.data()?.[correction.field] ?? '');
      tx.update(teacherRef, { [correction.field]: value, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
      tx.create(db.collection('teacherServiceHistory').doc(), { schoolId: correction.schoolId, teacherId: correction.teacherId, eventType: 'correction_approved', field: correction.field, before, after: value, correctionRequestId: requestId, actorUid: uid, eventAt: FieldValue.serverTimestamp() });
    }
    tx.update(requestRef, { status: decision, decisionBy: uid, decisionAt: FieldValue.serverTimestamp(), decisionNote: note });
    tx.create(db.collection('auditLogs').doc(), { actorUid: uid, actorRole: 'school_admin', schoolId: correction.schoolId, action: `teacher_correction_${decision}`, entityType: 'teacherCorrectionRequest', entityId: requestId, teacherId: correction.teacherId, createdAt: FieldValue.serverTimestamp() });
  });
  const teacherUsers = await db.collection('users').where('role', '==', 'teacher').where('teacherId', '==', notifyTeacherId).where('schoolId', '==', notifySchoolId).where('active', '==', true).limit(5).get();
  await Promise.all(teacherUsers.docs.map(d => sendNotice(d.id, notifySchoolId, decision === 'approved' ? 'اصلاح کی درخواست منظور' : 'اصلاح کی درخواست مسترد', decision === 'approved' ? 'آپ کے سروس ریکارڈ کی اصلاح منظور کر دی گئی ہے۔' : 'آپ کی اصلاح کی درخواست مسترد کر دی گئی ہے۔', 'teacher_correction_decision', requestId)));
  return { requestId, status: decision };
});

export const submitTeacherCorrectionRequest = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const field = cleanText(request.data?.field, 'فیلڈ', 80);
  const requestedValue = cleanText(request.data?.requestedValue, 'درست معلومات', 500);
  const reason = cleanText(request.data?.reason, 'وجہ', 500);
  const userSnap = await db.doc(`users/${uid}`).get();
  const profile = userSnap.data();
  if (!userSnap.exists || profile?.active !== true || profile?.role !== 'teacher' || typeof profile?.schoolId !== 'string' || typeof profile?.teacherId !== 'string') throw new HttpsError('permission-denied', 'صرف فعال استاد اصلاح کی درخواست بھیج سکتا ہے۔');
  const teacherRef = db.doc(`teachers/${profile.teacherId}`);
  const teacherSnap = await teacherRef.get();
  if (!teacherSnap.exists || teacherSnap.data()?.schoolId !== profile.schoolId) throw new HttpsError('failed-precondition', 'آپ کا سروس ریکارڈ اسکول کے ساتھ منسلک نہیں۔');
  const allowed = ['name','cnic','personalNo','mobile','email','designation','category','bps','qualification'];
  if (!allowed.includes(field)) throw new HttpsError('invalid-argument', 'اس فیلڈ کی اصلاح آن لائن دستیاب نہیں۔');
  const ref = db.collection('teacherCorrectionRequests').doc();
  await ref.create({ teacherId: profile.teacherId, schoolId: profile.schoolId, requestedBy: uid, field, currentValue: String(teacherSnap.data()?.[field] ?? ''), requestedValue, reason, status: 'pending', createdAt: FieldValue.serverTimestamp() });
  const admins = await db.collection('users').where('role', '==', 'school_admin').where('schoolId', '==', profile.schoolId).where('active', '==', true).limit(10).get();
  await Promise.all(admins.docs.map(d => sendNotice(d.id, profile.schoolId, 'استاد کی اصلاح کی درخواست', 'ایک استاد نے اپنے سروس ریکارڈ میں اصلاح کی درخواست بھیجی ہے۔ براہِ کرم درخواست کا جائزہ لیں۔', 'teacher_correction_request', ref.id)));
  return { requestId: ref.id, status: 'pending' };
});

// Transfer discovery returns only safe, public school directory fields to an authenticated School Admin.
export const listTransferSchools = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const userSnap = await db.doc(`users/${uid}`).get();
  const profile = userSnap.data();
  if (!userSnap.exists || profile?.active !== true || profile?.role !== 'school_admin' || typeof profile?.schoolId !== 'string') {
    throw new HttpsError('permission-denied', 'صرف فعال School Admin اسکول ڈائریکٹری دیکھ سکتا ہے۔');
  }
  const schools = await db.collection('schools').where('status', '==', 'active').limit(500).get();
  return { schools: schools.docs.filter(d => d.id !== profile.schoolId).map(d => ({
    id: d.id, name: String(d.data().name ?? ''), emisCode: String(d.data().emisCode ?? ''), district: String(d.data().district ?? '')
  })) };
});

export const requestStudentTransfer = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const studentId = cleanText(request.data?.studentId, 'Student ID', 128);
  const toSchoolId = cleanText(request.data?.toSchoolId, 'وصول کرنے والے اسکول کی شناخت', 128);
  const reason = typeof request.data?.reason === 'string' ? request.data.reason.trim().slice(0, 500) : '';
  const userSnap = await db.doc(`users/${uid}`).get();
  const profile = userSnap.data();
  if (!userSnap.exists || profile?.active !== true || profile?.role !== 'school_admin' || typeof profile?.schoolId !== 'string') {
    throw new HttpsError('permission-denied', 'صرف فعال School Admin تبادلے کی درخواست بھیج سکتا ہے۔');
  }
  const fromSchoolId = profile.schoolId;
  if (fromSchoolId === toSchoolId) throw new HttpsError('invalid-argument', 'طالب علم پہلے ہی اسی اسکول میں ہے۔');
  const studentRef = db.doc(`students/${studentId}`);
  const targetRef = db.doc(`schools/${toSchoolId}`);
  const transferRef = db.collection('transferRequests').doc();
  await db.runTransaction(async tx => {
    const [studentSnap, targetSnap, sourceSnap] = await Promise.all([tx.get(studentRef), tx.get(targetRef), tx.get(db.doc(`schools/${fromSchoolId}`))]);
    if (!studentSnap.exists || studentSnap.data()?.schoolId !== fromSchoolId || studentSnap.data()?.status !== 'active') {
      throw new HttpsError('failed-precondition', 'طالب علم کا فعال ریکارڈ آپ کے اسکول میں موجود نہیں۔');
    }
    if (!targetSnap.exists || targetSnap.data()?.status !== 'active') throw new HttpsError('failed-precondition', 'وصول کرنے والا اسکول فعال نہیں۔');
    if (!sourceSnap.exists) throw new HttpsError('failed-precondition', 'بھیجنے والے اسکول کا ریکارڈ موجود نہیں۔');
    const duplicate = await tx.get(db.collection('transferRequests').where('studentId', '==', studentId).where('status', '==', 'pending').limit(1));
    if (!duplicate.empty) throw new HttpsError('already-exists', 'اس طالب علم کی ایک تبادلہ درخواست پہلے سے زیرِ التوا ہے۔');
    tx.create(transferRef, {
      studentId, studentName: String(studentSnap.data()?.name ?? ''), fromSchoolId, toSchoolId,
      fromSchoolName: String(sourceSnap.data()?.name ?? ''),
      toSchoolName: String(targetSnap.data()?.name ?? ''), reason, status: 'pending',
      requestedBy: uid, createdAt: FieldValue.serverTimestamp()
    });
    tx.create(db.collection('auditLogs').doc(), { actorUid: uid, actorRole: 'school_admin', schoolId: fromSchoolId, action: 'student_transfer_requested', entityType: 'student', entityId: studentId, toSchoolId, createdAt: FieldValue.serverTimestamp() });
  });
  return { requestId: transferRef.id, status: 'pending' };
});

export const reviewStudentTransfer = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const requestId = cleanText(request.data?.requestId, 'درخواست شناخت', 128);
  const decision = request.data?.decision;
  if (decision !== 'approved' && decision !== 'rejected') throw new HttpsError('invalid-argument', 'فیصلہ درست نہیں۔');
  const userSnap = await db.doc(`users/${uid}`).get();
  const profile = userSnap.data();
  if (!userSnap.exists || profile?.active !== true || profile?.role !== 'school_admin' || typeof profile?.schoolId !== 'string') {
    throw new HttpsError('permission-denied', 'صرف فعال School Admin فیصلہ کر سکتا ہے۔');
  }
  const transferRef = db.doc(`transferRequests/${requestId}`);
  await db.runTransaction(async tx => {
    const transferSnap = await tx.get(transferRef);
    if (!transferSnap.exists) throw new HttpsError('not-found', 'تبادلہ درخواست نہیں ملی۔');
    const transfer = transferSnap.data()!;
    if (transfer.toSchoolId !== profile.schoolId) throw new HttpsError('permission-denied', 'صرف وصول کرنے والا اسکول درخواست کا فیصلہ کر سکتا ہے۔');
    if (transfer.status !== 'pending') throw new HttpsError('failed-precondition', 'یہ درخواست پہلے ہی نمٹائی جا چکی ہے۔');
    const studentRef = db.doc(`students/${String(transfer.studentId)}`);
    const studentSnap = await tx.get(studentRef);
    if (decision === 'approved') {
      if (!studentSnap.exists || studentSnap.data()?.schoolId !== transfer.fromSchoolId || studentSnap.data()?.status !== 'active') {
        throw new HttpsError('failed-precondition', 'طالب علم کا موجودہ ریکارڈ تبدیل ہو چکا ہے؛ تبادلہ مکمل نہیں ہو سکتا۔');
      }
      tx.update(studentRef, { schoolId: transfer.toSchoolId, transferredAt: FieldValue.serverTimestamp(), transferredBy: uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
      tx.create(db.collection('transferHistory').doc(), {
        studentId: transfer.studentId, studentName: transfer.studentName, fromSchoolId: transfer.fromSchoolId,
        toSchoolId: transfer.toSchoolId, requestId, reason: transfer.reason ?? '', approvedBy: uid,
        approvedAt: FieldValue.serverTimestamp(), createdAt: FieldValue.serverTimestamp()
      });
      tx.create(db.collection('studentHistory').doc(), { schoolId: transfer.fromSchoolId, studentId: transfer.studentId, eventType: 'transferred_out', toSchoolId: transfer.toSchoolId, eventDate: FieldValue.serverTimestamp(), actorUid: uid });
      tx.create(db.collection('studentHistory').doc(), { schoolId: transfer.toSchoolId, studentId: transfer.studentId, eventType: 'transferred_in', fromSchoolId: transfer.fromSchoolId, eventDate: FieldValue.serverTimestamp(), actorUid: uid });
    }
    tx.update(transferRef, { status: decision, reviewedBy: uid, reviewedAt: FieldValue.serverTimestamp() });
    tx.create(db.collection('auditLogs').doc(), { actorUid: uid, actorRole: 'school_admin', schoolId: profile.schoolId, action: `student_transfer_${decision}`, entityType: 'student', entityId: String(transfer.studentId), fromSchoolId: transfer.fromSchoolId, toSchoolId: transfer.toSchoolId, createdAt: FieldValue.serverTimestamp() });
  });
  return { requestId, status: decision };
});

const schoolOperationFields: Record<string, string[]> = {
  markazTargets: ['markazName','markazCode','session','targetStudents','actualStudents','targetTeachers','actualTeachers','remarks'],
  schoolFunds: ['fundType','financialYear','referenceNo','entryDate','entryType','amount','description','remarks'],
  schoolDocuments: ['title','documentType','documentDate','description','storagePath','fileName','fileSize','mimeType']
};

export const createSchoolOperationRecord = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const userSnap = await db.doc(`users/${uid}`).get();
  const profile = userSnap.data();
  if (!userSnap.exists || profile?.active !== true || profile?.role !== 'school_admin' || typeof profile?.schoolId !== 'string') {
    throw new HttpsError('permission-denied', 'صرف فعال School Admin اندراج کر سکتا ہے۔');
  }
  const collectionName = cleanText(request.data?.collectionName, 'ماڈیول', 40);
  const allowed = schoolOperationFields[collectionName];
  if (!allowed) throw new HttpsError('invalid-argument', 'ماڈیول درست نہیں۔');
  const input = request.data?.record;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpsError('invalid-argument', 'ریکارڈ کی معلومات درست نہیں۔');
  const record: Record<string, unknown> = {};
  for (const key of allowed) if (key in input) record[key] = input[key];
  const required: Record<string, string[]> = {
    markazTargets: ['markazName','session'], schoolFunds: ['fundType','financialYear','entryDate','entryType','description'], schoolDocuments: ['title','documentType','storagePath','fileName','mimeType']
  };
  for (const key of required[collectionName]) if (typeof record[key] !== 'string' || !(record[key] as string).trim()) throw new HttpsError('invalid-argument', `${key} لازمی ہے۔`);
  for (const key of ['targetStudents','actualStudents','targetTeachers','actualTeachers','amount','fileSize']) {
    if (key in record && (typeof record[key] !== 'number' || !Number.isFinite(record[key]) || (record[key] as number) < 0)) throw new HttpsError('invalid-argument', `${key} کی قدر درست نہیں۔`);
  }
  if (collectionName === 'schoolFunds' && (!(record.amount as number) || (record.amount as number) <= 0)) throw new HttpsError('invalid-argument', 'فنڈ کی رقم صفر سے زیادہ ہونی چاہیے۔');
  if (collectionName === 'schoolDocuments') {
    const schoolId = profile.schoolId as string;
    const mime = String(record.mimeType);
    const permitted = ['application/pdf','image/jpeg','image/png','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
    if (typeof record.storagePath !== 'string' || !record.storagePath.startsWith(`schoolFiles/${schoolId}/`) || !permitted.includes(mime) || typeof record.fileSize !== 'number' || record.fileSize > 10 * 1024 * 1024) {
      throw new HttpsError('invalid-argument', 'دستاویز کی فائل یا اسکول کی حد درست نہیں۔');
    }
  }
  const ref = db.collection(collectionName).doc();
  await db.runTransaction(async tx => {
    tx.create(ref, { ...record, schoolId: profile.schoolId, status: 'active', createdAt: FieldValue.serverTimestamp(), createdBy: uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    tx.create(db.collection('auditLogs').doc(), { actorUid: uid, actorRole: 'school_admin', schoolId: profile.schoolId, action: `${collectionName}_created`, entityType: collectionName, entityId: ref.id, createdAt: FieldValue.serverTimestamp() });
  });
  return { recordId: ref.id, status: 'created' };
});

export const archiveSchoolOperationRecord = onCall({ region }, async (request) => {
  const uid = requireUid(request);
  const userSnap = await db.doc(`users/${uid}`).get();
  const profile = userSnap.data();
  if (!userSnap.exists || profile?.active !== true || profile?.role !== 'school_admin' || typeof profile?.schoolId !== 'string') throw new HttpsError('permission-denied', 'صرف فعال School Admin آرکائیو کر سکتا ہے۔');
  const collectionName = cleanText(request.data?.collectionName, 'ماڈیول', 40);
  if (!schoolOperationFields[collectionName]) throw new HttpsError('invalid-argument', 'ماڈیول درست نہیں۔');
  const recordId = cleanText(request.data?.recordId, 'ریکارڈ شناخت', 128);
  const ref = db.doc(`${collectionName}/${recordId}`);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()?.schoolId !== profile.schoolId) throw new HttpsError('permission-denied', 'ریکارڈ آپ کے اسکول سے تعلق نہیں رکھتا۔');
    if (snap.data()?.status === 'archived') throw new HttpsError('failed-precondition', 'ریکارڈ پہلے ہی آرکائیو ہے۔');
    tx.update(ref, { status: 'archived', archivedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    tx.create(db.collection('auditLogs').doc(), { actorUid: uid, actorRole: 'school_admin', schoolId: profile.schoolId, action: `${collectionName}_archived`, entityType: collectionName, entityId: recordId, createdAt: FieldValue.serverTimestamp() });
  });
  return { recordId, status: 'archived' };
});


// Super Admin provisions portal identities through Firebase Admin SDK; clients cannot write users/{uid}.
export const createPortalUser = onCall({ region }, async (request) => {
  const uid = requireUid(request); await requireSuperAdmin(uid);
  const email = cleanText(request.data?.email, 'ای میل', 160).toLowerCase();
  const password = cleanText(request.data?.password, 'عارضی پاس ورڈ', 128);
  const role = request.data?.role;
  const schoolId = typeof request.data?.schoolId === 'string' ? request.data.schoolId.trim() : '';
  const teacherId = typeof request.data?.teacherId === 'string' ? request.data.teacherId.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpsError('invalid-argument', 'ای میل درست درج کریں۔');
  if (password.length < 10) throw new HttpsError('invalid-argument', 'عارضی پاس ورڈ کم از کم 10 حروف کا ہونا چاہیے۔');
  if (!['super_admin','school_admin','teacher'].includes(role)) throw new HttpsError('invalid-argument', 'رول درست منتخب کریں۔');
  if (role !== 'super_admin') {
    if (!schoolId) throw new HttpsError('invalid-argument', 'اسکول منتخب کرنا لازمی ہے۔');
    const school = await db.doc(`schools/${schoolId}`).get();
    if (!school.exists || school.data()?.status !== 'active') throw new HttpsError('failed-precondition', 'منتخب اسکول موجود یا فعال نہیں۔');
  }
  if (role === 'teacher') {
    if (!teacherId) throw new HttpsError('invalid-argument', 'Teacher ID لازمی ہے۔');
    const teacher = await db.doc(`teachers/${teacherId}`).get();
    if (!teacher.exists || teacher.data()?.schoolId !== schoolId) throw new HttpsError('failed-precondition', 'Teacher ID اسی اسکول کے موجودہ استاد سے منسلک نہیں۔');
  }
  let createdUid: string | undefined;
  let profileCreated = false;
  try {
    const account = await getAuth().createUser({ email, password, disabled: false });
    createdUid = account.uid;
    await db.doc(`users/${account.uid}`).create({ email, role, active: true, ...(schoolId ? { schoolId } : {}), ...(teacherId ? { teacherId } : {}), createdAt: FieldValue.serverTimestamp(), createdBy: uid, updatedAt: FieldValue.serverTimestamp() });
    profileCreated = true;
    await db.collection('auditLogs').add({ actorUid: uid, actorRole: 'super_admin', action: 'portal_user_created', entityType: 'user', entityId: account.uid, targetEmail: email, targetRole: role, schoolId: schoolId || null, createdAt: FieldValue.serverTimestamp() });
    return { uid: account.uid, email, role, status: 'created' };
  } catch (error) {
    if (createdUid && profileCreated) { try { await db.doc(`users/${createdUid}`).delete(); } catch { /* best-effort rollback */ } }
    if (createdUid) { try { await getAuth().deleteUser(createdUid); } catch { /* best-effort rollback */ } }
    if (error instanceof HttpsError) throw error;
    const code = (error as { code?: string })?.code;
    if (code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'اس ای میل کا اکاؤنٹ پہلے سے موجود ہے۔');
    throw new HttpsError('internal', 'اکاؤنٹ نہیں بن سکا۔ Firebase Auth اور Firestore کنکشن چیک کریں۔');
  }
});

export const setPortalUserStatus = onCall({ region }, async (request) => {
  const uid = requireUid(request); await requireSuperAdmin(uid);
  const targetUid = cleanText(request.data?.userId, 'صارف شناخت', 128);
  const active = request.data?.active;
  if (typeof active !== 'boolean') throw new HttpsError('invalid-argument', 'صارف کی حالت درست نہیں۔');
  if (targetUid === uid) throw new HttpsError('failed-precondition', 'اپنے موجودہ اکاؤنٹ کو خود غیر فعال نہیں کیا جا سکتا۔');
  const ref = db.doc(`users/${targetUid}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'صارف پروفائل نہیں ملا۔');
  const previousActive = snap.data()?.active === true;
  if (!active && snap.data()?.role === 'super_admin' && previousActive) {
    const admins = await db.collection('users').where('role', '==', 'super_admin').where('active', '==', true).get();
    if (admins.size <= 1) throw new HttpsError('failed-precondition', 'آخری فعال Super Admin اکاؤنٹ غیر فعال نہیں کیا جا سکتا۔');
  }
  try {
    await ref.update({ active, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    await getAuth().updateUser(targetUid, { disabled: !active });
    await db.collection('auditLogs').add({ actorUid: uid, actorRole: 'super_admin', action: active ? 'portal_user_activated' : 'portal_user_deactivated', entityType: 'user', entityId: targetUid, targetRole: snap.data()?.role ?? null, schoolId: snap.data()?.schoolId ?? null, createdAt: FieldValue.serverTimestamp() });
    return { userId: targetUid, active };
  } catch {
    try { await ref.update({ active: previousActive, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid }); } catch { /* keep access denied if rollback fails */ }
    try { await getAuth().updateUser(targetUid, { disabled: !previousActive }); } catch { /* best-effort auth rollback */ }
    throw new HttpsError('internal', 'صارف کی حالت تبدیل نہیں ہو سکی؛ Firebase Auth اور Firestore کنکشن چیک کریں۔');
  }
});

// Safe, create-only school backup restore. Existing document IDs are never overwritten.
const RESTORE_COLLECTIONS = [
  'students', 'deletedStudents', 'teachers', 'teacherServiceHistory',
  'teacherCorrectionRequests', 'classEnrollments', 'studentAttendance',
  'studentResults', 'markazTargets', 'schoolFunds', 'schoolDocuments', 'studentHistory'
] as const;
export const restoreSchoolBackupChunk = onCall({ region, timeoutSeconds: 120, memory: '512MiB' }, async (request) => {
  const uid = requireUid(request);
  const profileSnap = await db.doc(`users/${uid}`).get();
  const profile = profileSnap.data();
  if (!profileSnap.exists || profile?.active !== true || !['school_admin', 'super_admin'].includes(String(profile?.role))) {
    throw new HttpsError('permission-denied', 'صرف فعال School Admin یا Super Admin بیک اپ بحال کر سکتا ہے۔');
  }
  const collectionName = cleanText(request.data?.collectionName, 'Collection', 80);
  if (!(RESTORE_COLLECTIONS as readonly string[]).includes(collectionName)) throw new HttpsError('invalid-argument', 'یہ Collection بحالی کے لیے منظور شدہ نہیں۔');
  const rows = request.data?.records;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 100) throw new HttpsError('invalid-argument', 'ایک درخواست میں 1 سے 100 ریکارڈ بھیجیں۔');
  const records: Array<{ id: string; data: Record<string, unknown> }> = [];
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.id !== 'string' || !row.id.trim() || row.id.length > 128 || row.id.includes('/')) {
      throw new HttpsError('invalid-argument', 'بیک اپ میں ایک ریکارڈ کی ID درست نہیں۔');
    }
    if (ids.has(row.id)) throw new HttpsError('invalid-argument', 'اسی حصے میں ایک ہی ID دوبارہ موجود ہے۔');
    ids.add(row.id);
    const { id, ...data } = row as Record<string, unknown>;
    if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.schoolId !== 'string' || !data.schoolId) {
      throw new HttpsError('failed-precondition', 'ہر ریکارڈ کے ساتھ schoolId لازمی ہے۔');
    }
    if (profile.role === 'school_admin' && data.schoolId !== profile.schoolId) {
      throw new HttpsError('permission-denied', 'بیک اپ میں دوسرے اسکول کا ریکارڈ موجود ہے۔');
    }
    if (JSON.stringify(data).length > 700_000) throw new HttpsError('invalid-argument', 'ایک ریکارڈ کا حجم بہت زیادہ ہے۔');
    records.push({ id, data });
  }
  const schoolIds = [...new Set(records.map(r => String(r.data.schoolId)))];
  if (profile.role === 'super_admin' && schoolIds.length > 1) {
    // Central operators may restore several schools, but each record still needs an explicit schoolId.
  }
  const result = await db.runTransaction(async tx => {
    const refs = records.map(r => db.collection(collectionName).doc(r.id));
    const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
    let created = 0; let skipped = 0;
    records.forEach((record, index) => {
      if (snapshots[index].exists) { skipped++; return; }
      tx.create(refs[index], { ...record.data, restoredAt: FieldValue.serverTimestamp(), restoredBy: uid });
      created++;
    });
    tx.create(db.collection('auditLogs').doc(), {
      actorUid: uid, actorRole: profile.role, schoolId: profile.schoolId ?? null,
      action: 'backup_restore_chunk', entityType: collectionName,
      entityId: `${created}_created_${skipped}_skipped`, recordCount: records.length,
      createdCount: created, skippedCount: skipped, createdAt: FieldValue.serverTimestamp()
    });
    return { created, skipped };
  });
  return { collectionName, ...result, processed: records.length };
});
