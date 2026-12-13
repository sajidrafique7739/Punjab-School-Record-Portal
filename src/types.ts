export type Role = 'super_admin' | 'school_admin' | 'teacher';
export type SectionKey = 'overview' | 'schools' | 'students' | 'teachers' | 'enrollment' | 'attendance' | 'results' | 'markaz' | 'funds' | 'documents' | 'transfers' | 'users' | 'audit' | 'settings' | 'backup' | 'notifications';
export interface PortalUser { uid: string; email: string; role: Role; active: true; schoolId?: string; teacherId?: string; }
