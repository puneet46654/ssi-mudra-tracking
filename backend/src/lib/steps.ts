export type Department = 'Production' | 'Quality' | 'Store';
export const DEPARTMENTS: Department[] = ['Production', 'Quality', 'Store'];

/** The 16 steps, in order. An instrument starts a step only after the one before it is completed. */
export const STEPS: { no: number; name: string; department: Department }[] = ([
  ['RFID burn', 'Production'], ['Assembly', 'Production'], ['Handover to IPQC', 'Production'], ['IPQC in progress', 'Quality'],
  ['IPQC done', 'Quality'], ['Pretension - 1', 'Production'], ['RFID & articulation', 'Production'], ['Pretension - 2', 'Production'],
  ['Force check & documentation', 'Production'], ['Handover to FQC', 'Production'], ['FQC in progress', 'Quality'],
  ['Handover to packing', 'Quality'], ['Final packaging & DHR check', 'Production'], ['ERP packing', 'Production'],
  ['Handover to store', 'Production'], ['Receiving in store', 'Store'],
] as [string, Department][]).map(([name, department], i) => ({ no: i + 1, name, department }));

export const LAST_STEP = STEPS.length;

export const stepName = (no: number) => STEPS[no - 1]?.name ?? '';
