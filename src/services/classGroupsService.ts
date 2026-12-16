import { supabase } from './supabase';

export type BillingCycle = 'monthly' | 'quarterly' | 'yearly' | 'one_time';

export interface ClassGroup {
  id: string;
  institute_id: string;
  name: string;
  fee_amount: number | null;
  billing_cycle: BillingCycle;
  is_active: boolean;
  created_at: string;
}

export interface CreateClassGroupInput {
  instituteId: string;
  name: string;
  feeAmount?: number;
  billingCycle?: BillingCycle;
}

// 1. Fetch class groups for an institute
export async function getClassGroups(
  instituteId: string,
  options?: { includeInactive?: boolean }
): Promise<ClassGroup[]> {
  let query = supabase
    .from('class_groups')
    .select('*')
    .eq('institute_id', instituteId)
    .order('created_at', { ascending: true });

  if (!options?.includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as ClassGroup[];
}

// 2. Create a custom class group / batch (free-text name)
export async function createClassGroup({
  instituteId,
  name,
  feeAmount = 0,
  billingCycle = 'monthly',
}: CreateClassGroupInput): Promise<ClassGroup> {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error('Class group name is required');
  }

  const { data, error } = await supabase
    .from('class_groups')
    .insert({
      institute_id: instituteId,
      name: cleanName,
      fee_amount: Number.isFinite(feeAmount) ? feeAmount : 0,
      billing_cycle: billingCycle,
      is_active: true,
    })
    .select()
    .single();

  if (error) throw error;
  return data as ClassGroup;
}

// 3. Archive or unarchive a class group
export async function setClassGroupActive(
  groupId: string,
  isActive: boolean
): Promise<ClassGroup> {
  const { data, error } = await supabase
    .from('class_groups')
    .update({ is_active: isActive })
    .eq('id', groupId)
    .select()
    .single();

  if (error) throw error;
  return data as ClassGroup;
}

// 4. Assign / link a student to a class group
export async function assignStudentToClassGroup(params: {
  instituteId: string;
  studentId: string;
  classGroupId: string;
}): Promise<void> {
  const { instituteId, studentId, classGroupId } = params;

  const { error } = await supabase
    .from('student_class_groups')
    .upsert(
      {
        institute_id: instituteId,
        student_id: studentId,
        class_group_id: classGroupId,
        is_active: true,
      },
      { onConflict: 'student_id,class_group_id' }
    );

  if (error) throw error;
}

// 5. Fetch active class groups for a given student
export async function getStudentClassGroups(studentId: string) {
  const { data, error } = await supabase
    .from('student_class_groups')
    .select(`
      id,
      class_group_id,
      is_active,
      joined_at,
      class_groups (
        id,
        name,
        fee_amount,
        billing_cycle,
        is_active
      )
    `)
    .eq('student_id', studentId)
    .eq('is_active', true);

  if (error) throw error;
  return data ?? [];
}