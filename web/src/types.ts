export interface Mon { key: string; species: number; form: number; gender: number; name: string; formName?: string; nickname?: string; level: number; game: string; gameId: number; gen: number; trainer: string; trainerId: string; mine: boolean; met?: string; place?: string; metLevel: number; ball?: string; nature?: string; ability?: string; language?: string; mark?: string; egg: boolean; where: string; raw: string; context: string }
export interface Scan { id: string; game: string; gameId: number; gen: number; trainer: string; trainerId: string; play: string; playMinutes: number; started?: string; shinies: Mon[] }
/** One shiny in the collection. `mon` is read from the save; everything else is this app's or yours. */
export interface Entry {
  key: string; mon: Mon; core?: string; save?: string; where?: string; left?: boolean; sample?: boolean; deleted?: boolean; added: string; updated: number;
  /** In-game play time, in minutes: at the scan that found it, and at the scan before that. */
  play?: number; playBefore?: number;
  encounters?: number; hunt?: string; note?: string;
}
export interface Save { id: string; game: string; trainer: string; trainerId: string; play: number; started?: string; scanned: string; count: number; sample?: boolean; deleted?: boolean; updated: number }
export interface Data { entries: Entry[]; saves: Save[] }
export interface Game { name: string; ids: number[]; gen: number; shiny: string }
export interface Catalogue { core: string; names: string[]; games: Game[]; forms: Record<string, string[]> }
