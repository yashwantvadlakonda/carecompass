export const clinicSources = {
  Dubai: [
    'https://www.mediclinic.ae/en/our-locations/mediclinic-city-hospital',
    'https://www.mediclinic.ae/en/our-locations/mediclinic-parkview-hospital',
    'https://kingscollegehospitaldubai.com/',
    'https://www.asterclinic.ae/speciality/',
    'https://www.medcare.ae/en/',
  ],
  Singapore: [
    'https://www.rafflesmedicalgroup.com/clinic/raffles-medical-ang-mo-kio/',
    'https://www.sgh.com.sg/',
    'https://www.nuh.com.sg/',
    'https://healthwaymedical.com/',
    'https://www.kkh.com.sg/',
  ],
  London: [
    'https://www.hcahealthcare.co.uk/',
    'https://www.clevelandcliniclondon.uk/',
    'https://www.cromwellhospital.com/',
    'https://www.kch.nhs.uk/services/',
    'https://www.guysandstthomas.nhs.uk/',
  ],
} as const

export type ClinicCity = keyof typeof clinicSources
