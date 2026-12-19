export const destinations = [
  {
    name: 'Dubai',
    emergencyNumbers: 'ambulance 998 · police 999',
  },
  {
    name: 'Singapore',
    emergencyNumbers: 'ambulance 995 · police 999',
  },
  {
    name: 'London',
    emergencyNumbers: 'emergency services 999',
  },
] as const

export type DestinationCity = (typeof destinations)[number]['name']

export function emergencyNumbersFor(city: string) {
  return (
    destinations.find((destination) => destination.name === city)
      ?.emergencyNumbers ?? 'your local emergency number'
  )
}
