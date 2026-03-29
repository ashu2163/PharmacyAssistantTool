/**
 * Seed data for India-focused medicine master catalog.
 * Covers common generics (NLEM-style), fixed-dose combos, and popular brand names.
 * Replace or extend via import from your regulatory source (e.g. CDSCO-derived CSV) later.
 */
import { normalizeMedicineName } from "../src/lib/medicine-normalize";

export type MedicineMasterRow = {
  name: string;
  prescriptionRequired: boolean;
};

const INDIAN_BRANDS_AND_PRODUCTS: MedicineMasterRow[] = [
  { name: "Crocin 500mg Tablet", prescriptionRequired: false },
  { name: "Crocin Advance Tablet", prescriptionRequired: false },
  { name: "Calpol 650mg Tablet", prescriptionRequired: false },
  { name: "Calpol 500mg Tablet", prescriptionRequired: false },
  { name: "Calpol Paediatric Drops", prescriptionRequired: false },
  { name: "Dolo 650 Tablet", prescriptionRequired: false },
  { name: "Dolo 500 Tablet", prescriptionRequired: false },
  { name: "Combiflam Tablet", prescriptionRequired: false },
  { name: "Flexon MR Tablet", prescriptionRequired: false },
  { name: "Brufen 400 Tablet", prescriptionRequired: false },
  { name: "Ibugesic Plus Tablet", prescriptionRequired: false },
  { name: "Vicks Action 500 Tablet", prescriptionRequired: false },
  { name: "Sinarest Tablet", prescriptionRequired: false },
  { name: "Sinarest AF Tablet", prescriptionRequired: false },
  { name: "Maxtra Tablet", prescriptionRequired: false },
  { name: "Montair LC Tablet", prescriptionRequired: true },
  { name: "Montair 10mg Tablet", prescriptionRequired: true },
  { name: "Allegra 120mg Tablet", prescriptionRequired: false },
  { name: "Allegra-M Tablet", prescriptionRequired: false },
  { name: "Azithral 500 Tablet", prescriptionRequired: true },
  { name: "Azee 500 Tablet", prescriptionRequired: true },
  { name: "Augmentin 625 Duo Tablet", prescriptionRequired: true },
  { name: "Augmentin Duo Syrup", prescriptionRequired: true },
  { name: "Clamp Kid Forte Dry Syrup", prescriptionRequired: true },
  { name: "Pantocid 40mg Tablet", prescriptionRequired: true },
  { name: "Pan 40 Tablet", prescriptionRequired: true },
  { name: "Rantac 150mg Tablet", prescriptionRequired: false },
  { name: "Omez 20mg Capsule", prescriptionRequired: false },
  { name: "Omez D Capsule", prescriptionRequired: true },
  { name: "Razo 20 Tablet", prescriptionRequired: true },
  { name: "Shelcal 500 Tablet", prescriptionRequired: false },
  { name: "Zincovit Tablet", prescriptionRequired: false },
  { name: "Becosules Capsule", prescriptionRequired: false },
  { name: "Electral ORS Powder", prescriptionRequired: false },
  { name: "Electral RTD", prescriptionRequired: false },
  { name: "ORS-L Zinc", prescriptionRequired: false },
  { name: "Glucose-D Powder", prescriptionRequired: false },
  { name: "Benadryl Syrup", prescriptionRequired: false },
  { name: "Corex Syrup", prescriptionRequired: true },
  { name: "Ascoril LS Syrup", prescriptionRequired: true },
  { name: "Ascoril D Plus Syrup", prescriptionRequired: true },
  { name: "Alex Syrup", prescriptionRequired: false },
  { name: "Zifi 200 Tablet", prescriptionRequired: true },
  { name: "Taxim-O 200 Tablet", prescriptionRequired: true },
  { name: "Monocef-O 200 Tablet", prescriptionRequired: true },
  { name: "Oflox-OZ Tablet", prescriptionRequired: true },
  { name: "Normet Tablet", prescriptionRequired: true },
  { name: "Rifagut 400 Tablet", prescriptionRequired: true },
  { name: "Voveran SR 100 Tablet", prescriptionRequired: true },
  { name: "Volini Spray", prescriptionRequired: false },
  { name: "Moov Spray", prescriptionRequired: false },
  { name: "Betadine Ointment", prescriptionRequired: false },
  { name: "Soframycin Skin Cream", prescriptionRequired: false },
  { name: "Fourderm Cream", prescriptionRequired: true },
  { name: "Candid-B Cream", prescriptionRequired: true },
  { name: "Lulican Cream", prescriptionRequired: true },
  { name: "T-Bact Ointment", prescriptionRequired: true },
  { name: "Nicip Plus Tablet", prescriptionRequired: false },
  { name: "Nise Tablet", prescriptionRequired: false },
  { name: "Enzoflam Tablet", prescriptionRequired: true },
  { name: "Ecosprin 75 Tablet", prescriptionRequired: false },
  { name: "Ecosprin AV 75 Capsule", prescriptionRequired: true },
  { name: "Clopitab A 75 Capsule", prescriptionRequired: true },
  { name: "Telma 40 Tablet", prescriptionRequired: true },
  { name: "Telma AM Tablet", prescriptionRequired: true },
  { name: "Amlong 5 Tablet", prescriptionRequired: true },
  { name: "Metolar XR 50 Capsule", prescriptionRequired: true },
  { name: "Glycomet 500 Tablet", prescriptionRequired: true },
  { name: "Glycomet GP 1 Tablet", prescriptionRequired: true },
  { name: "Janumet Tablet", prescriptionRequired: true },
  { name: "Galvus Met 50/500 Tablet", prescriptionRequired: true },
  { name: "Mixtard 30 Injection", prescriptionRequired: true },
  { name: "Lantus Solostar", prescriptionRequired: true },
  { name: "Basalog One Injection", prescriptionRequired: true },
  { name: "Thyrox 50 Tablet", prescriptionRequired: true },
  { name: "Eltroxin 50 Tablet", prescriptionRequired: true },
  { name: "Thyronorm 75 Tablet", prescriptionRequired: true },
  { name: "Atorva 20 Tablet", prescriptionRequired: true },
  { name: "Rosuvas 10 Tablet", prescriptionRequired: true },
  { name: "Storvas 20 Tablet", prescriptionRequired: true },
  { name: "Shelcal HD Tablet", prescriptionRequired: false },
  { name: "Depura Oral Solution", prescriptionRequired: false },
  { name: "Zinc acetate Tablet", prescriptionRequired: false },
  { name: "Zinc sulphate Tablet", prescriptionRequired: false },
  { name: "Loperamide 2mg Capsule", prescriptionRequired: false },
  { name: "Eldoper Tablet", prescriptionRequired: false },
  { name: "Ondem MD Tablet", prescriptionRequired: true },
  { name: "Domstal Tablet", prescriptionRequired: true },
  { name: "Pan-D Capsule", prescriptionRequired: true },
  { name: "Rabeloc 20 Tablet", prescriptionRequired: true },
  { name: "Nexpro RD 40 Capsule", prescriptionRequired: true },
  { name: "Duolin Inhaler", prescriptionRequired: true },
  { name: "Foracort 200 Inhaler", prescriptionRequired: true },
  { name: "Asthalin Inhaler", prescriptionRequired: true },
  { name: "Montair FX Tablet", prescriptionRequired: true },
  { name: "Levocet M Tablet", prescriptionRequired: false },
  { name: "Okacet Tablet", prescriptionRequired: false },
  { name: "Avil 25 Tablet", prescriptionRequired: false },
  { name: "Dexona Tablet", prescriptionRequired: true },
  { name: "Wysolone 10 Tablet", prescriptionRequired: true },
  { name: "Medrol 4mg Tablet", prescriptionRequired: true },
  { name: "Deriphyllin Tablet", prescriptionRequired: true },
  { name: "Budecort Inhaler 100", prescriptionRequired: true },
  { name: "Nasivion Nasal Drops", prescriptionRequired: false },
  { name: "Otrivin Nasal Drops", prescriptionRequired: false },
  { name: "Refresh Tears Eye Drops", prescriptionRequired: false },
  { name: "Moxiflox Eye Drops", prescriptionRequired: true },
  { name: "Ciplox Eye Ointment", prescriptionRequired: true },
  { name: "Tobacin Eye Drops", prescriptionRequired: true },
];

type GenericSpec = { generic: string; strengths: string[]; form: string; rx: boolean };

const GENERIC_SPECS: GenericSpec[] = [
  { generic: "Paracetamol", strengths: ["500mg", "650mg"], form: "Tablet", rx: false },
  { generic: "Paracetamol", strengths: ["125mg/5ml"], form: "Oral Suspension", rx: false },
  { generic: "Ibuprofen", strengths: ["400mg", "200mg"], form: "Tablet", rx: false },
  { generic: "Aspirin", strengths: ["75mg", "325mg"], form: "Tablet", rx: false },
  { generic: "Diclofenac", strengths: ["50mg"], form: "Tablet", rx: true },
  { generic: "Aceclofenac", strengths: ["100mg"], form: "Tablet", rx: true },
  { generic: "Cetirizine", strengths: ["10mg", "5mg"], form: "Tablet", rx: false },
  { generic: "Levocetirizine", strengths: ["5mg"], form: "Tablet", rx: false },
  { generic: "Loratadine", strengths: ["10mg"], form: "Tablet", rx: false },
  { generic: "Fexofenadine", strengths: ["120mg", "180mg"], form: "Tablet", rx: false },
  { generic: "Montelukast", strengths: ["10mg", "4mg"], form: "Tablet", rx: true },
  { generic: "Ranitidine", strengths: ["150mg"], form: "Tablet", rx: false },
  { generic: "Famotidine", strengths: ["20mg"], form: "Tablet", rx: false },
  { generic: "Omeprazole", strengths: ["20mg", "40mg"], form: "Capsule", rx: false },
  { generic: "Pantoprazole", strengths: ["40mg"], form: "Tablet", rx: true },
  { generic: "Rabeprazole", strengths: ["20mg"], form: "Tablet", rx: true },
  { generic: "Esomeprazole", strengths: ["40mg"], form: "Tablet", rx: true },
  { generic: "Azithromycin", strengths: ["500mg", "250mg"], form: "Tablet", rx: true },
  { generic: "Amoxicillin", strengths: ["500mg", "250mg"], form: "Capsule", rx: true },
  { generic: "Cephalexin", strengths: ["500mg", "250mg"], form: "Capsule", rx: true },
  { generic: "Cefixime", strengths: ["200mg"], form: "Tablet", rx: true },
  { generic: "Ciprofloxacin", strengths: ["500mg", "250mg"], form: "Tablet", rx: true },
  { generic: "Ofloxacin", strengths: ["200mg"], form: "Tablet", rx: true },
  { generic: "Levofloxacin", strengths: ["500mg"], form: "Tablet", rx: true },
  { generic: "Metronidazole", strengths: ["400mg"], form: "Tablet", rx: true },
  { generic: "Tinidazole", strengths: ["500mg"], form: "Tablet", rx: true },
  { generic: "Doxycycline", strengths: ["100mg"], form: "Capsule", rx: true },
  { generic: "Clindamycin", strengths: ["300mg"], form: "Capsule", rx: true },
  { generic: "Fluconazole", strengths: ["150mg"], form: "Tablet", rx: true },
  { generic: "Itraconazole", strengths: ["100mg"], form: "Capsule", rx: true },
  { generic: "Metformin", strengths: ["500mg", "850mg"], form: "Tablet", rx: true },
  { generic: "Glimepiride", strengths: ["1mg", "2mg"], form: "Tablet", rx: true },
  { generic: "Gliclazide", strengths: ["40mg", "80mg"], form: "Tablet", rx: true },
  { generic: "Sitagliptin", strengths: ["50mg", "100mg"], form: "Tablet", rx: true },
  { generic: "Amlodipine", strengths: ["5mg", "10mg"], form: "Tablet", rx: true },
  { generic: "Atenolol", strengths: ["50mg", "25mg"], form: "Tablet", rx: true },
  { generic: "Metoprolol", strengths: ["50mg", "25mg"], form: "Tablet", rx: true },
  { generic: "Bisoprolol", strengths: ["5mg"], form: "Tablet", rx: true },
  { generic: "Losartan", strengths: ["50mg", "25mg"], form: "Tablet", rx: true },
  { generic: "Telmisartan", strengths: ["40mg", "80mg"], form: "Tablet", rx: true },
  { generic: "Olmesartan", strengths: ["20mg", "40mg"], form: "Tablet", rx: true },
  { generic: "Hydrochlorothiazide", strengths: ["12.5mg", "25mg"], form: "Tablet", rx: true },
  { generic: "Spironolactone", strengths: ["25mg", "50mg"], form: "Tablet", rx: true },
  { generic: "Furosemide", strengths: ["40mg"], form: "Tablet", rx: true },
  { generic: "Atorvastatin", strengths: ["10mg", "20mg", "40mg"], form: "Tablet", rx: true },
  { generic: "Rosuvastatin", strengths: ["5mg", "10mg", "20mg"], form: "Tablet", rx: true },
  { generic: "Simvastatin", strengths: ["20mg"], form: "Tablet", rx: true },
  { generic: "Fenofibrate", strengths: ["160mg"], form: "Tablet", rx: true },
  { generic: "Clopidogrel", strengths: ["75mg"], form: "Tablet", rx: true },
  { generic: "Aspirin", strengths: ["75mg"], form: "Enteric coated Tablet", rx: false },
  { generic: "Warfarin", strengths: ["2mg", "5mg"], form: "Tablet", rx: true },
  { generic: "Levothyroxine", strengths: ["25mcg", "50mcg", "75mcg", "100mcg"], form: "Tablet", rx: true },
  { generic: "Carbamazepine", strengths: ["200mg"], form: "Tablet", rx: true },
  { generic: "Phenytoin", strengths: ["100mg"], form: "Capsule", rx: true },
  { generic: "Gabapentin", strengths: ["300mg"], form: "Capsule", rx: true },
  { generic: "Pregabalin", strengths: ["75mg", "150mg"], form: "Capsule", rx: true },
  { generic: "Amitriptyline", strengths: ["10mg", "25mg"], form: "Tablet", rx: true },
  { generic: "Sertraline", strengths: ["50mg"], form: "Tablet", rx: true },
  { generic: "Escitalopram", strengths: ["10mg"], form: "Tablet", rx: true },
  { generic: "Alprazolam", strengths: ["0.25mg", "0.5mg"], form: "Tablet", rx: true },
  { generic: "Clonazepam", strengths: ["0.5mg"], form: "Tablet", rx: true },
  { generic: "Salbutamol", strengths: ["4mg"], form: "Tablet", rx: true },
  { generic: "Salbutamol", strengths: ["100mcg/dose"], form: "Inhaler", rx: true },
  { generic: "Budesonide", strengths: ["200mcg"], form: "Inhaler", rx: true },
  { generic: "Formoterol", strengths: ["6mcg"], form: "Inhaler", rx: true },
  { generic: "Tiotropium", strengths: ["18mcg"], form: "Inhaler Capsule", rx: true },
  { generic: "Iron sucrose", strengths: ["100mg/5ml"], form: "Injection", rx: true },
];

function expandGenerics(): MedicineMasterRow[] {
  const out: MedicineMasterRow[] = [];
  for (const spec of GENERIC_SPECS) {
    const strengths = Array.isArray(spec.strengths) ? spec.strengths : [spec.strengths];
    for (const st of strengths) {
      const name = `${spec.generic} ${st} ${spec.form}`;
      out.push({ name, prescriptionRequired: spec.rx });
    }
  }
  return out;
}

const COMBOS: MedicineMasterRow[] = [
  { name: "Amoxicillin 500mg + Clavulanic acid 125mg Tablet", prescriptionRequired: true },
  { name: "Amoxicillin 875mg + Clavulanic acid 125mg Tablet", prescriptionRequired: true },
  { name: "Levocetirizine 5mg + Montelukast 10mg Tablet", prescriptionRequired: true },
  { name: "Aceclofenac 100mg + Paracetamol 325mg Tablet", prescriptionRequired: true },
  { name: "Diclofenac 50mg + Paracetamol 325mg Tablet", prescriptionRequired: true },
  { name: "Trypsin Chymotrypsin Tablet", prescriptionRequired: true },
  { name: "L-Ornithine L-Aspartate Granules", prescriptionRequired: true },
  { name: "Ferrous sulphate + Folic acid Tablet", prescriptionRequired: false },
  { name: "Calcium + Vitamin D3 Tablet", prescriptionRequired: false },
  { name: "Methylcobalamin 1500mcg Tablet", prescriptionRequired: false },
  { name: "Cholecalciferol 60000 IU Sachet", prescriptionRequired: false },
  { name: "ORS Powder (WHO formula)", prescriptionRequired: false },
  { name: "Zinc sulphate dispersible Tablet", prescriptionRequired: false },
];

export function buildMedicineMasterSeedRows(): MedicineMasterRow[] {
  const map = new Map<string, MedicineMasterRow>();

  function add(row: MedicineMasterRow) {
    const key = normalizeMedicineName(row.name);
    if (!key) return;
    if (!map.has(key)) {
      map.set(key, row);
    }
  }

  for (const row of INDIAN_BRANDS_AND_PRODUCTS) add(row);
  for (const row of expandGenerics()) add(row);
  for (const row of COMBOS) add(row);

  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
