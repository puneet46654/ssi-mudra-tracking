import { db, type Write } from '../db/store';
import { catalogItem, defectTypeItem, typeItem } from './catalog';

/**
 * First contents of the lists. Instrument types and names come from the picture shared in Teams;
 * names cut off there end in "…" and are marked "Check name" until the full name is entered.
 * The defect types are a first proposal, to be confirmed with Quality.
 */
export const INSTRUMENT_LIST: [type: string, instruments: string[]][] = [
  ["Bipolar Energy Instruments", [
    "Curved Bipolar…",
    "Fenestrated Bipolar Forceps",
    "Fenestrated Bipolar Forceps-S",
    "Long Bipolar Gr…",
    "Maryland Bipolar Forceps",
    "Maryland Bipolar Forceps-S",
    "Micro Maryland…",
    "Small Bipolar Forceps",
    "Small Bipolar Forceps-S",
    "XpertSeal",
  ]],
  ["Clip applicators", [
    "Medium Titanium Clip Applier",
    "Medium Titanium Clip Applier-S",
    "NasLock™ - Large Clip Applier",
    "NasLock™ - Medium Clip Applier",
    "NasLock™ - Me… (2nd)",
    "Small Titanium Clip Applier",
    "Small Titanium Clip Applier-S",
  ]],
  ["Grasper And Forceps", [
    "Black Diamond Forceps",
    "Black Diamond Forceps-S",
    "Bowel Grasper",
    "Cadiere Forceps",
    "Cadiere Forceps-S",
    "Cobra Forceps",
    "DeBakey Forceps",
    "DeBakey Forceps-S",
    "Fine Tissue Forceps",
    "Fine Tissue Forceps-S",
    "Grasping Forceps",
    "Grasping Forceps-S",
    "Grasping Retractor",
    "Long Tip Forceps",
    "Long Tip Forceps-S",
    "Micro Grasping…",
    "Resano Forceps",
    "Resano Forceps-S",
    "Tenaculum Forceps",
    "Tenaculum Forceps-S",
    "Tip-Up Fenestrated Grasper",
  ]],
  ["Monopolar Energy Instruments", [
    "Cautery Hook",
    "Cautery Hook-S",
    "Cautery Spatula",
    "Cautery Spatula-S",
    "Maryland Dissector",
    "Maryland Dissector-S",
    "Micro Monopolar… (1st)",
    "Micro Monopolar… (2nd)",
    "Micro Monopolar… (3rd)",
    "Monopolar Curved Scissors",
    "Monopolar Curved Scissors-S",
  ]],
  ["Needle Drivers", [
    "Large Needle Driver",
    "Large Needle Driver-S",
    "Micro Needle Driver",
    "SeVana® Cut Needle Driver",
    "SeVana® Cut Needle Driver-S",
    "Super Needle Driver",
    "Super Needle Driver-S",
    "Super SeVana®…",
  ]],
  ["Retractors", [
    "Cardiac Stabilizer",
    "Valve Retractor-… (1st)",
    "Valve Retractor-… (2nd)",
    "Valve Retractor-… (3rd)",
    "Valve Retractor-… (4th)",
  ]],
  ["Scalpels", [
    "Micro Scalpel",
    "Micro Scalpel-S",
  ]],
  ["Scissors", [
    "Curved Cold Scissors",
    "Curved Cold Scissors-S",
    "Fine Tip Scissors",
    "Fine Tip Scissors-S",
    "Round Tip Scissors",
    "Round Tip Scissors-S",
  ]],
  ["Staplers", [
    "Anastoflex 45",
    "Anastoflex 60",
  ]],
  ["Ultrasonic", [
    "SeliCut",
  ]],
];

/** Names not fully readable in the picture. */
const UNSURE = ['Medium Titanium Clip Applier', 'Medium Titanium Clip Applier-S', 'Small Titanium Clip Applier', 'Small Titanium Clip Applier-S'];

export const DEFECT_LIST = ['Cable tension low', 'Surface scratch', 'Articulation stiff', 'Jaw misaligned', 'RFID not readable', 'Other'];

/** Fills the lists of a new, empty table. Does nothing when they already exist. */
export async function addStarterLists(): Promise<boolean> {
  if ((await db.query({ pk: 'CATALOG', limit: 1 })).length) return false;
  const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const writes: Write[] = [
    ...INSTRUMENT_LIST.flatMap(([type, names]) => [
      { put: typeItem({ id: slug(type), name: type }) },
      ...names.map((name) => ({
        put: catalogItem({ id: `${slug(type)}-${slug(name)}`, typeId: slug(type), name, ...(name.includes('…') || UNSURE.includes(name) ? { checkName: true } : {}) }),
      })),
    ]),
    ...DEFECT_LIST.map((name, i) => ({ put: defectTypeItem({ id: slug(name), name, position: i + 1 }) })),
  ];
  // DynamoDB takes at most 100 items in one write.
  for (let i = 0; i < writes.length; i += 80) await db.write(...writes.slice(i, i + 80));
  return true;
}
