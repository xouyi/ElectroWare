import type { ZoneColor } from '../../shared/project'

/** Names of the zone and note colours, in the interface language. */
export const zoneName = (c: ZoneColor): string => ({
  slate: L('Gri', 'Grey'), blue: L('Mavi', 'Blue'), green: L('Yeşil', 'Green'), amber: L('Sarı', 'Yellow'),
  red: L('Kırmızı', 'Red'), violet: L('Mor', 'Purple'), orange: L('Turuncu', 'Orange'), cyan: L('Turkuaz', 'Teal'),
})[c]
