/**
 * Artist mode catalogs. Facts (title, album, year, real track 1 / last track,
 * released as a single, featured artists) come from the albums themselves.
 * fame, acclaim, energy and roles are GAME RATINGS, hand-set for play
 * balance. They are not chart, sales or streaming figures.
 *
 * Row format:
 *   title | album | year | fame | acclaim | energy | roles | flags | features
 * roles: i intro, l lead single, b banger, f feature, s slow / R&B, d deep cut, o outro
 * flags: O real album opener, C real album closer, S released as a single
 */
import type { ArtistCatalog, ArtistRoleId, ArtistSong } from '../lib/artistMode/types.ts';

const ROLE_CODES: Record<string, ArtistRoleId> = {
  i: 'intro',
  l: 'lead',
  b: 'banger',
  f: 'feature',
  s: 'slow',
  d: 'deep',
  o: 'outro',
};

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function parseRows(artistId: string, artist: string, rows: string): ArtistSong[] {
  return rows
    .trim()
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [title, album, year, fame, acclaim, energy, roles, flags = '', features = ''] = line.split('|').map((part) => part.trim());
      const roleList = roles.split(',').map((code) => ROLE_CODES[code.trim()]).filter(Boolean);
      return {
        id: `${artistId}:${slug(title)}`,
        artistId,
        artist,
        title,
        album,
        year: Number(year),
        fame: Number(fame),
        acclaim: Number(acclaim),
        energy: Number(energy),
        roles: roleList,
        isAlbumOpener: flags.includes('O'),
        isAlbumCloser: flags.includes('C'),
        isSingle: flags.includes('S'),
        features: features ? features.split(',').map((name) => name.trim()).filter(Boolean) : [],
      };
    });
}

const KANYE = parseRows('kanye-west', 'Kanye West', `
Through the Wire | The College Dropout | 2004 | 80 | 85 | 62 | l,d | S
Jesus Walks | The College Dropout | 2004 | 85 | 92 | 78 | l,b | S
All Falls Down | The College Dropout | 2004 | 82 | 85 | 58 | l,f,s | S | Syleena Johnson
Spaceship | The College Dropout | 2004 | 45 | 80 | 52 | s,d,f | | GLC, Consequence
Last Call | The College Dropout | 2004 | 35 | 82 | 60 | o,d | C
Gold Digger | Late Registration | 2005 | 95 | 82 | 82 | l,b,f | S | Jamie Foxx
Touch the Sky | Late Registration | 2005 | 82 | 82 | 85 | l,b,f | S | Lupe Fiasco
Heard 'Em Say | Late Registration | 2005 | 65 | 85 | 50 | i,s,f | S | Adam Levine
Hey Mama | Late Registration | 2005 | 60 | 82 | 60 | s,d |
Diamonds from Sierra Leone (Remix) | Late Registration | 2005 | 70 | 88 | 75 | b,f | S | Jay-Z
Gone | Late Registration | 2005 | 50 | 88 | 72 | o,d,f | | Consequence, Cam'ron
Good Morning | Graduation | 2007 | 72 | 85 | 60 | i | O
Champion | Graduation | 2007 | 62 | 82 | 75 | b,d |
Stronger | Graduation | 2007 | 97 | 85 | 92 | l,b | S
I Wonder | Graduation | 2007 | 62 | 88 | 62 | s,d |
Good Life | Graduation | 2007 | 85 | 80 | 80 | l,b,f | S | T-Pain
Can't Tell Me Nothing | Graduation | 2007 | 78 | 90 | 70 | l,b | S
Flashing Lights | Graduation | 2007 | 88 | 88 | 72 | l,s,f | S | Dwele
Homecoming | Graduation | 2007 | 70 | 80 | 76 | l,f | S | Chris Martin
Big Brother | Graduation | 2007 | 45 | 82 | 65 | o,d | C
Say You Will | 808s & Heartbreak | 2008 | 40 | 80 | 35 | i,s,d | O
Heartless | 808s & Heartbreak | 2008 | 92 | 85 | 70 | l,s | S
Love Lockdown | 808s & Heartbreak | 2008 | 80 | 82 | 72 | l,s | S
Street Lights | 808s & Heartbreak | 2008 | 50 | 85 | 45 | s,d |
Coldest Winter | 808s & Heartbreak | 2008 | 45 | 78 | 55 | o,d | C
Dark Fantasy | My Beautiful Dark Twisted Fantasy | 2010 | 72 | 95 | 82 | i | O
POWER | My Beautiful Dark Twisted Fantasy | 2010 | 90 | 92 | 90 | l,b | S
All of the Lights | My Beautiful Dark Twisted Fantasy | 2010 | 90 | 92 | 88 | l,b,f | S | Rihanna, Kid Cudi
Monster | My Beautiful Dark Twisted Fantasy | 2010 | 85 | 92 | 86 | b,f | S | Jay-Z, Rick Ross, Nicki Minaj, Bon Iver
Devil in a New Dress | My Beautiful Dark Twisted Fantasy | 2010 | 60 | 95 | 58 | s,d,f | | Rick Ross
Runaway | My Beautiful Dark Twisted Fantasy | 2010 | 88 | 98 | 55 | l,s,o,f | S | Pusha T
Blame Game | My Beautiful Dark Twisted Fantasy | 2010 | 45 | 88 | 45 | s,d,f | | John Legend
Lost in the World | My Beautiful Dark Twisted Fantasy | 2010 | 55 | 90 | 80 | o,b,f | | Bon Iver
Mercy | Cruel Summer | 2012 | 82 | 75 | 88 | b,f | S | Big Sean, Pusha T, 2 Chainz
On Sight | Yeezus | 2013 | 45 | 85 | 90 | i,b,d | O
Black Skinhead | Yeezus | 2013 | 75 | 88 | 95 | l,b | S
Blood on the Leaves | Yeezus | 2013 | 60 | 90 | 75 | s,d |
Bound 2 | Yeezus | 2013 | 82 | 85 | 60 | l,s,o | S,C
Ultralight Beam | The Life of Pablo | 2016 | 75 | 95 | 50 | i,s,f | O | Chance the Rapper, Kirk Franklin
Father Stretch My Hands Pt. 1 | The Life of Pablo | 2016 | 80 | 88 | 72 | b,f | | Kid Cudi
Real Friends | The Life of Pablo | 2016 | 60 | 85 | 50 | s,d | S
Fade | The Life of Pablo | 2016 | 50 | 80 | 85 | b,o |
Saint Pablo | The Life of Pablo | 2016 | 40 | 88 | 55 | o,d,f | C | Sampha
Ghost Town | ye | 2018 | 65 | 90 | 70 | o,d,f | | Kid Cudi, PARTYNEXTDOOR
Violent Crimes | ye | 2018 | 45 | 80 | 50 | o,s | C
Hurricane | Donda | 2021 | 70 | 82 | 60 | l,s,f | S | The Weeknd, Lil Baby
Off the Grid | Donda | 2021 | 55 | 82 | 85 | b,f | | Playboi Carti, Fivio Foreign
Moon | Donda | 2021 | 45 | 85 | 40 | s,d,f | | Kid Cudi, Don Toliver
`);

const DRAKE = parseRows('drake', 'Drake', `
Fireworks | Thank Me Later | 2010 | 45 | 78 | 55 | i,s,f | O | Alicia Keys
Over | Thank Me Later | 2010 | 75 | 75 | 82 | l,b | S
Find Your Love | Thank Me Later | 2010 | 72 | 70 | 60 | l,s | S
Miss Me | Thank Me Later | 2010 | 55 | 70 | 78 | b,f | S | Lil Wayne
Thank Me Now | Thank Me Later | 2010 | 40 | 75 | 62 | o,d | C
Over My Dead Body | Take Care | 2011 | 55 | 88 | 50 | i,d | O
Headlines | Take Care | 2011 | 85 | 82 | 78 | l,b | S
Crew Love | Take Care | 2011 | 70 | 85 | 52 | s,f,d | | The Weeknd
Take Care | Take Care | 2011 | 82 | 85 | 68 | l,s,f | S | Rihanna
Marvins Room | Take Care | 2011 | 80 | 90 | 38 | s,d | S
The Motto | Take Care | 2011 | 82 | 70 | 80 | b,f | S | Lil Wayne
HYFR | Take Care | 2011 | 55 | 70 | 78 | b,f | S | Lil Wayne
The Ride | Take Care | 2011 | 30 | 82 | 45 | o,d | C
Tuscan Leather | Nothing Was the Same | 2013 | 55 | 90 | 75 | i,d | O
Started from the Bottom | Nothing Was the Same | 2013 | 90 | 78 | 85 | l,b | S
Worst Behavior | Nothing Was the Same | 2013 | 60 | 78 | 85 | b,d |
Furthest Thing | Nothing Was the Same | 2013 | 50 | 88 | 58 | s,d |
Hold On, We're Going Home | Nothing Was the Same | 2013 | 88 | 85 | 65 | l,s,f | S | Majid Jordan
Pound Cake / Paris Morton Music 2 | Nothing Was the Same | 2013 | 50 | 88 | 72 | o,f | C | Jay-Z
Legend | If You're Reading This It's Too Late | 2015 | 60 | 85 | 65 | i | O
Energy | If You're Reading This It's Too Late | 2015 | 72 | 80 | 82 | l,b | S
Know Yourself | If You're Reading This It's Too Late | 2015 | 80 | 85 | 85 | b,d |
6 God | If You're Reading This It's Too Late | 2015 | 40 | 72 | 88 | b,d |
Back to Back | Back to Back | 2015 | 80 | 78 | 82 | b,l | S
Keep the Family Close | Views | 2016 | 45 | 85 | 50 | i,s,d | O
Controlla | Views | 2016 | 70 | 75 | 58 | s,d |
One Dance | Views | 2016 | 97 | 78 | 72 | l,f | S | Wizkid, Kyla
Too Good | Views | 2016 | 75 | 72 | 70 | s,f | S | Rihanna
Hotline Bling | Views | 2016 | 95 | 75 | 62 | l,s | S
Passionfruit | More Life | 2017 | 85 | 85 | 60 | l,s | S
Survival | Scorpion | 2018 | 40 | 80 | 70 | i | O
Nonstop | Scorpion | 2018 | 75 | 72 | 85 | b | S
God's Plan | Scorpion | 2018 | 98 | 75 | 65 | l | S
In My Feelings | Scorpion | 2018 | 90 | 65 | 80 | l,b | S
Nice for What | Scorpion | 2018 | 85 | 80 | 82 | l,b | S
March 14 | Scorpion | 2018 | 30 | 85 | 50 | o,d | C
Toosie Slide | Dark Lane Demo Tapes | 2020 | 70 | 50 | 65 | l,b | S
Champagne Poetry | Certified Lover Boy | 2021 | 55 | 85 | 60 | i,d | O
Fair Trade | Certified Lover Boy | 2021 | 72 | 75 | 62 | s,f,d | | Travis Scott
Way 2 Sexy | Certified Lover Boy | 2021 | 75 | 55 | 82 | b,f | S | Future, Young Thug
Jimmy Cooks | Honestly, Nevermind | 2022 | 72 | 75 | 88 | b,f,o | C | 21 Savage
`);

const KENDRICK = parseRows('kendrick-lamar', 'Kendrick Lamar', `
Sherane a.k.a Master Splinter's Daughter | good kid, m.A.A.d city | 2012 | 45 | 90 | 55 | i,d | O
Backseat Freestyle | good kid, m.A.A.d city | 2012 | 75 | 85 | 88 | b | S
The Art of Peer Pressure | good kid, m.A.A.d city | 2012 | 45 | 90 | 62 | d |
Money Trees | good kid, m.A.A.d city | 2012 | 92 | 95 | 58 | l,s,f | | Jay Rock
Poetic Justice | good kid, m.A.A.d city | 2012 | 75 | 85 | 52 | l,s,f | S | Drake
good kid | good kid, m.A.A.d city | 2012 | 40 | 88 | 60 | d |
m.A.A.d city | good kid, m.A.A.d city | 2012 | 80 | 95 | 88 | b,f | S | MC Eiht
Swimming Pools (Drank) | good kid, m.A.A.d city | 2012 | 88 | 88 | 70 | l | S
Sing About Me, I'm Dying of Thirst | good kid, m.A.A.d city | 2012 | 55 | 98 | 50 | s,d |
Real | good kid, m.A.A.d city | 2012 | 35 | 85 | 50 | o,s,f | | Anna Wise
Compton | good kid, m.A.A.d city | 2012 | 50 | 85 | 78 | o,f | C | Dr. Dre
Wesley's Theory | To Pimp a Butterfly | 2015 | 55 | 92 | 70 | i,f | O | George Clinton, Thundercat
King Kunta | To Pimp a Butterfly | 2015 | 80 | 92 | 78 | l,b | S
These Walls | To Pimp a Butterfly | 2015 | 60 | 90 | 55 | s,f | S | Bilal, Anna Wise, Thundercat
u | To Pimp a Butterfly | 2015 | 40 | 92 | 45 | s,d |
Alright | To Pimp a Butterfly | 2015 | 85 | 98 | 72 | l,b | S
The Blacker the Berry | To Pimp a Butterfly | 2015 | 55 | 92 | 85 | b,d | S
i | To Pimp a Butterfly | 2015 | 60 | 85 | 80 | l | S
Mortal Man | To Pimp a Butterfly | 2015 | 35 | 95 | 45 | o,d | C
BLOOD. | DAMN. | 2017 | 35 | 85 | 40 | i,d | O
DNA. | DAMN. | 2017 | 88 | 92 | 92 | l,b | S
ELEMENT. | DAMN. | 2017 | 60 | 85 | 80 | b,d |
LOYALTY. | DAMN. | 2017 | 75 | 78 | 60 | s,f | S | Rihanna
HUMBLE. | DAMN. | 2017 | 98 | 85 | 88 | l,b | S
LOVE. | DAMN. | 2017 | 85 | 80 | 55 | l,s,f | S | Zacari
XXX. | DAMN. | 2017 | 45 | 90 | 85 | b,f,d | | U2
FEAR. | DAMN. | 2017 | 40 | 95 | 50 | s,d |
DUCKWORTH. | DAMN. | 2017 | 45 | 95 | 72 | o,d | C
United in Grief | Mr. Morale & the Big Steppers | 2022 | 45 | 88 | 72 | i,d | O
N95 | Mr. Morale & the Big Steppers | 2022 | 72 | 85 | 78 | l,b | S
Die Hard | Mr. Morale & the Big Steppers | 2022 | 65 | 80 | 62 | s,f | S | Blxst, Amanda Reifer
Rich Spirit | Mr. Morale & the Big Steppers | 2022 | 60 | 80 | 60 | s,d | S
Count Me Out | Mr. Morale & the Big Steppers | 2022 | 50 | 85 | 70 | d |
Mirror | Mr. Morale & the Big Steppers | 2022 | 40 | 78 | 60 | o | C
The Heart Part 5 | The Heart Part 5 | 2022 | 60 | 92 | 62 | i,d | S
Not Like Us | Not Like Us | 2024 | 99 | 85 | 90 | l,b | S
wacced out murals | GNX | 2024 | 45 | 85 | 70 | i | O
squabble up | GNX | 2024 | 75 | 80 | 88 | b | S
luther | GNX | 2024 | 92 | 80 | 50 | l,s,f | S | SZA
tv off | GNX | 2024 | 82 | 82 | 90 | b,f | S | Lefty Gunplay
gloria | GNX | 2024 | 55 | 82 | 50 | o,s,f | C | SZA
`);

export const ARTIST_CATALOGS: ArtistCatalog[] = [
  { id: 'kanye-west', name: 'Kanye West', demand: 230_000, songs: KANYE },
  { id: 'drake', name: 'Drake', demand: 260_000, songs: DRAKE },
  { id: 'kendrick-lamar', name: 'Kendrick Lamar', demand: 240_000, songs: KENDRICK },
];

export function getArtistCatalog(id: string): ArtistCatalog | undefined {
  return ARTIST_CATALOGS.find((catalog) => catalog.id === id);
}
