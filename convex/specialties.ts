export const specialties = [
  'Allergy and Immunology',
  'Cardiology',
  'Dermatology',
  'Emergency Medicine',
  'Endocrinology',
  'Family Medicine',
  'Gastroenterology',
  'General Practice',
  'Neurology',
  'Obstetrics and Gynecology',
  'Ophthalmology',
  'Orthopedics',
  'Otolaryngology',
  'Pediatrics',
  'Psychiatry',
  'Pulmonology',
  'Urology',
] as const

export type Specialty = (typeof specialties)[number]
