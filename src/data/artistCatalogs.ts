/**
 * Artist mode catalogs. Facts (title, album, year, real track 1 / last track,
 * released as a single, featured artists) come from the albums themselves.
 * fame, acclaim, energy and roles are GAME RATINGS, hand-set for play
 * balance. They are not chart, sales or streaming figures.
 *
 * Row format:
 *   title | album | year | fame | acclaim | energy | roles | flags | features
 * roles: i intro, l lead single, b banger, f feature, s slow / R&B, d deep cut, o outro
 * flags: O real album opener, C real album closer, S released as a single,
 *   U was unsure once: older challenge links may leave these songs out, so the mark stays
 *   X never dealt: we couldn't confirm the song exists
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
        unsure: flags.includes('U'),
        ...(flags.includes('X') ? { withheld: true } : {}),
        features: features ? features.split(',').map((name) => name.trim()).filter(Boolean) : [],
      };
    });
}

const KANYE = parseRows('kanye-west', 'Kanye West', `
Through the Wire | The College Dropout | 2004 | 80 | 85 | 62 | l | S
Jesus Walks | The College Dropout | 2004 | 85 | 92 | 82 | l,b | S
All Falls Down | The College Dropout | 2004 | 82 | 85 | 58 | l,f,s | S | Syleena Johnson
Spaceship | The College Dropout | 2004 | 45 | 80 | 52 | s,d,f | | GLC, Consequence
Last Call | The College Dropout | 2004 | 35 | 82 | 60 | o,d | C
Gold Digger | Late Registration | 2005 | 95 | 82 | 82 | l,b,f | S | Jamie Foxx
Touch the Sky | Late Registration | 2005 | 82 | 82 | 85 | l,b,f | S | Lupe Fiasco
Heard 'Em Say | Late Registration | 2005 | 65 | 85 | 50 | i,s,f | S | Adam Levine
Hey Mama | Late Registration | 2005 | 60 | 82 | 60 | s,d |
Diamonds from Sierra Leone (Remix) | Late Registration | 2005 | 70 | 88 | 80 | b,f | S | Jay-Z
Gone | Late Registration | 2005 | 50 | 88 | 72 | o,d,f | | Consequence, Cam'ron
Good Morning | Graduation | 2007 | 72 | 85 | 60 | i | O
Champion | Graduation | 2007 | 62 | 82 | 80 | b,d |
Stronger | Graduation | 2007 | 97 | 85 | 92 | l,b | S
I Wonder | Graduation | 2007 | 62 | 88 | 62 | s,d |
Good Life | Graduation | 2007 | 85 | 80 | 80 | l,b,f | S | T-Pain
Can't Tell Me Nothing | Graduation | 2007 | 78 | 90 | 70 | l | S
Flashing Lights | Graduation | 2007 | 88 | 88 | 72 | l,f | S | Dwele
Homecoming | Graduation | 2007 | 70 | 80 | 76 | l,f | S | Chris Martin
Big Brother | Graduation | 2007 | 45 | 82 | 65 | o,d | C
Say You Will | 808s & Heartbreak | 2008 | 40 | 80 | 35 | i,s,d | O
Heartless | 808s & Heartbreak | 2008 | 92 | 85 | 62 | l,s | S
Love Lockdown | 808s & Heartbreak | 2008 | 80 | 82 | 72 | l | S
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
Blood on the Leaves | Yeezus | 2013 | 60 | 90 | 75 | d |
Bound 2 | Yeezus | 2013 | 82 | 85 | 60 | l,s,o | S,C
Ultralight Beam | The Life of Pablo | 2016 | 75 | 95 | 50 | i,s,f | O | Chance the Rapper, Kirk Franklin
Father Stretch My Hands Pt. 1 | The Life of Pablo | 2016 | 80 | 88 | 80 | b,f | | Kid Cudi
Real Friends | The Life of Pablo | 2016 | 60 | 85 | 50 | s,d | S
Fade | The Life of Pablo | 2016 | 50 | 80 | 85 | b,o |
Saint Pablo | The Life of Pablo | 2016 | 40 | 88 | 55 | o,d,f | C | Sampha
Ghost Town | ye | 2018 | 65 | 90 | 70 | o,d,f | | Kid Cudi, PARTYNEXTDOOR
Violent Crimes | ye | 2018 | 45 | 80 | 50 | o,s | C
Hurricane | Donda | 2021 | 70 | 82 | 60 | l,s,f | S | The Weeknd, Lil Baby
Off the Grid | Donda | 2021 | 55 | 82 | 85 | b,f | | Playboi Carti, Fivio Foreign
Moon | Donda | 2021 | 45 | 85 | 40 | s,d,f | | Kid Cudi, Don Toliver
# Round 7: more songs, written from memory (not checked against a store catalog).
Slow Jamz | The College Dropout | 2004 | 86 | 84 | 55 | l,s,f | S | Twista, Jamie Foxx
Ni**as in Paris | Watch the Throne | 2011 | 93 | 88 | 95 | l,b,f | S | Jay-Z
American Boy | Shine (Estelle) | 2008 | 86 | 82 | 72 | l,f | S | Estelle
Run This Town | The Blueprint 3 (Jay-Z) | 2009 | 84 | 78 | 80 | l,b,f | S | Jay-Z, Rihanna
Famous | The Life of Pablo | 2016 | 84 | 78 | 68 | l,f | S | Rihanna, Swizz Beatz
FourFiveSeconds | FourFiveSeconds (Rihanna) | 2015 | 84 | 76 | 50 | l,s,f | S,U | Rihanna, Paul McCartney
Forever | More than a Game Soundtrack (Drake) | 2009 | 82 | 80 | 88 | b,f | S,U | Drake, Lil Wayne, Eminem
E.T. | Teenage Dream: The Complete Confection (Katy Perry) | 2011 | 82 | 65 | 70 | l,f | S,U | Katy Perry
Otis | Watch the Throne | 2011 | 82 | 84 | 82 | l,b,f | S | Jay-Z, Otis Redding
Clique | Cruel Summer | 2012 | 80 | 78 | 78 | b,f | S | Jay-Z, Big Sean
I Love It | I Love It | 2018 | 78 | 55 | 85 | b,f | S,U | Lil Pump
Carnival | Vultures 1 | 2024 | 78 | 65 | 92 | b,f | S | Ty Dolla $ign, Rich the Kid, Playboi Carti
No Church in the Wild | Watch the Throne | 2011 | 76 | 85 | 70 | i,f | O | Jay-Z, Frank Ocean, The-Dream
No More Parties in LA | The Life of Pablo | 2016 | 76 | 88 | 65 | f,d | S | Kendrick Lamar
Swagga Like Us | Paper Trail (T.I.) | 2008 | 74 | 74 | 78 | b,f | S | Jay-Z, T.I., Lil Wayne
Follow God | Jesus Is King | 2019 | 72 | 72 | 80 | l,b | S
Father Stretch My Hands Pt. 2 | The Life of Pablo | 2016 | 72 | 76 | 82 | b,f |  | Desiigner
Knock You Down | In a Perfect World... (Keri Hilson) | 2009 | 72 | 64 | 55 | s,f | S,U | Keri Hilson, Ne-Yo
Waves | The Life of Pablo | 2016 | 70 | 76 | 55 | s,f | U | Chris Brown, Kid Cudi
Closed on Sunday | Jesus Is King | 2019 | 70 | 62 | 50 | s | S
New Slaves | Yeezus | 2013 | 70 | 88 | 72 | d | U
All Day | All Day | 2015 | 70 | 70 | 92 | b,f | S,U | Theophilus London, Allan Kingdom, Paul McCartney
Yikes | ye | 2018 | 70 | 74 | 78 | b
Reborn | Kids See Ghosts | 2018 | 68 | 86 | 35 | s,f |  | Kid Cudi
Praise God | Donda | 2021 | 68 | 72 | 82 | b,f |  | Travis Scott, Baby Keem
Birthday Song | Based on a T.R.U. Story (2 Chainz) | 2012 | 66 | 64 | 80 | b,f | S | 2 Chainz
Gorgeous | My Beautiful Dark Twisted Fantasy | 2010 | 66 | 90 | 60 | d,f |  | Kid Cudi, Raekwon
Never Let Me Down | The College Dropout | 2004 | 65 | 88 | 60 | d,f |  | Jay-Z, J. Ivy
All Mine | ye | 2018 | 65 | 66 | 62 | s,d
Believe What I Say | Donda | 2021 | 64 | 74 | 70 | d
Only One | Only One | 2014 | 64 | 74 | 20 | s,f,o | S,U | Paul McCartney
Drive Slow | Late Registration | 2005 | 62 | 84 | 40 | s,f | S | Paul Wall, GLC
So Appalled | My Beautiful Dark Twisted Fantasy | 2010 | 62 | 86 | 70 | d,f |  | Jay-Z, Pusha T, Prynce Cy Hi, Swizz Beatz, RZA
We Don't Care | The College Dropout | 2004 | 62 | 84 | 55 | i,d
Welcome to Heartbreak | 808s & Heartbreak | 2008 | 62 | 84 | 45 | s,d,f |  | Kid Cudi
Everything I Am | Graduation | 2007 | 62 | 84 | 30 | s,d
FML | The Life of Pablo | 2016 | 60 | 80 | 35 | s,d,f |  | The Weeknd
Amazing | 808s & Heartbreak | 2008 | 60 | 76 | 50 | s,f | S | Young Jeezy
I Am a God | Yeezus | 2013 | 60 | 80 | 85 | b,d
Hold My Liquor | Yeezus | 2013 | 60 | 86 | 35 | s,d,f |  | Chief Keef, Justin Vernon
Freee (Ghost Town Pt. 2) | Kids See Ghosts | 2018 | 60 | 82 | 85 | b,f | U | Kid Cudi
Feel the Love | Kids See Ghosts | 2018 | 60 | 80 | 90 | i,b,f | O,U | Kid Cudi, Pusha T
Family Business | The College Dropout | 2004 | 58 | 84 | 40 | s,d,o
Come to Life | Donda | 2021 | 58 | 80 | 35 | s,d,o
We Major | Late Registration | 2005 | 55 | 86 | 68 | d,f |  | Nas, Really Doe
I Thought About Killing You | ye | 2018 | 52 | 74 | 30 | i,d | O
Who Will Survive in America | My Beautiful Dark Twisted Fantasy | 2010 | 45 | 76 | 30 | o,d,f | C | Gil Scott-Heron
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
Take Care | Take Care | 2011 | 82 | 85 | 68 | l,f | S | Rihanna
Marvins Room | Take Care | 2011 | 80 | 90 | 38 | s | S
The Motto | Take Care | 2011 | 82 | 70 | 80 | b,f | S | Lil Wayne
HYFR | Take Care | 2011 | 55 | 70 | 78 | b,f | S | Lil Wayne
The Ride | Take Care | 2011 | 30 | 82 | 45 | o,d | C
Tuscan Leather | Nothing Was the Same | 2013 | 55 | 90 | 75 | i,d | O
Started from the Bottom | Nothing Was the Same | 2013 | 90 | 78 | 85 | l,b | S
Worst Behavior | Nothing Was the Same | 2013 | 60 | 78 | 85 | b,d |
Furthest Thing | Nothing Was the Same | 2013 | 50 | 88 | 58 | s,d |
Hold On, We're Going Home | Nothing Was the Same | 2013 | 88 | 85 | 60 | l,s,f | S | Majid Jordan
Pound Cake / Paris Morton Music 2 | Nothing Was the Same | 2013 | 50 | 88 | 72 | o,f | C | Jay-Z
Legend | If You're Reading This It's Too Late | 2015 | 60 | 85 | 65 | i | O
Energy | If You're Reading This It's Too Late | 2015 | 72 | 80 | 82 | l,b | S
Know Yourself | If You're Reading This It's Too Late | 2015 | 80 | 85 | 85 | b |
6PM in New York | If You're Reading This It's Too Late | 2015 | 35 | 82 | 45 | o,d | C
6 God | If You're Reading This It's Too Late | 2015 | 40 | 72 | 88 | b,d |
Back to Back | Back to Back | 2015 | 80 | 78 | 82 | b,l | S
Keep the Family Close | Views | 2016 | 45 | 85 | 50 | i,s,d | O
Controlla | Views | 2016 | 70 | 75 | 58 | s,d |
One Dance | Views | 2016 | 97 | 78 | 72 | l,f | S | Wizkid, Kyla
Too Good | Views | 2016 | 75 | 72 | 70 | l,f | S | Rihanna
Hotline Bling | Views | 2016 | 95 | 75 | 62 | l,s | S
Passionfruit | More Life | 2017 | 85 | 85 | 60 | l,s | S
Survival | Scorpion | 2018 | 40 | 80 | 70 | i | O
Nonstop | Scorpion | 2018 | 75 | 72 | 85 | b | S
God's Plan | Scorpion | 2018 | 98 | 75 | 65 | l | S
In My Feelings | Scorpion | 2018 | 90 | 65 | 80 | l,b | S
Nice for What | Scorpion | 2018 | 85 | 80 | 82 | l,b | S
March 14 | Scorpion | 2018 | 30 | 85 | 50 | o,d | C
Toosie Slide | Dark Lane Demo Tapes | 2020 | 70 | 50 | 65 | l | S
Champagne Poetry | Certified Lover Boy | 2021 | 55 | 85 | 60 | i,d | O
Fair Trade | Certified Lover Boy | 2021 | 72 | 75 | 62 | s,f | | Travis Scott
Way 2 Sexy | Certified Lover Boy | 2021 | 75 | 55 | 82 | b,f | S | Future, Young Thug
Jimmy Cooks | Honestly, Nevermind | 2022 | 72 | 75 | 88 | b,f,o | C | 21 Savage
# Round 7: more songs, written from memory (not checked against a store catalog).
Sicko Mode | Astroworld (Travis Scott) | 2018 | 96 | 90 | 92 | b,f | S | Travis Scott
Work | Anti (Rihanna) | 2016 | 92 | 78 | 62 | l,s,f | S | Rihanna
Best I Ever Had | So Far Gone | 2009 | 86 | 78 | 60 | l,s | S
What's My Name? | Loud (Rihanna) | 2010 | 86 | 72 | 65 | l,f | S | Rihanna
Forever | More than a Game Soundtrack | 2009 | 84 | 80 | 88 | b,f | S,U | Kanye West, Lil Wayne, Eminem
First Person Shooter | For All the Dogs | 2023 | 85 | 76 | 85 | b,f | S | J. Cole
Rich Flex | Her Loss | 2022 | 82 | 72 | 80 | i,b,f | O,S | 21 Savage
I'm on One | We the Best Forever (DJ Khaled) | 2011 | 82 | 72 | 70 | l,f | S | DJ Khaled, Rick Ross, Lil Wayne
Life Is Good | High Off Life (Future) | 2020 | 82 | 70 | 82 | b,f | S | Future
Fuckin' Problems | Long.Live.A$AP (A$AP Rocky) | 2012 | 80 | 74 | 82 | b,f | S | A$AP Rocky, 2 Chainz, Kendrick Lamar
Jumpman | What a Time to Be Alive | 2015 | 78 | 70 | 90 | b,f | S | Future
No Guidance | Indigo (Chris Brown) | 2019 | 78 | 66 | 45 | s,f | S | Chris Brown
Fake Love | More Life | 2017 | 76 | 72 | 60 | l,s | S
0 to 100 / The Catch Up | 0 to 100 / The Catch Up | 2014 | 76 | 84 | 85 | b | S,U
Spin Bout U | Her Loss | 2022 | 76 | 76 | 50 | s,f |  | 21 Savage
Laugh Now Cry Later | Laugh Now Cry Later | 2020 | 76 | 66 | 70 | l,f | S,U | Lil Durk
Love Me | I Am Not a Human Being II (Lil Wayne) | 2013 | 75 | 64 | 60 | s,f | S | Lil Wayne, Future
Mia | X 100pre (Bad Bunny) | 2018 | 75 | 68 | 70 | l,f | S | Bad Bunny
No Lie | Based on a T.R.U. Story (2 Chainz) | 2012 | 75 | 70 | 82 | b,f | S | 2 Chainz
Nokia | $ome $exy $ongs 4 U | 2025 | 75 | 66 | 82 | b,f | S,U | PARTYNEXTDOOR
Moment 4 Life | Pink Friday (Nicki Minaj) | 2010 | 72 | 72 | 62 | f | S | Nicki Minaj
Knife Talk | Certified Lover Boy | 2021 | 72 | 70 | 72 | f,d |  | 21 Savage, Project Pat
Walk It Talk It | Culture II (Migos) | 2018 | 72 | 66 | 78 | b,f | S | Migos
Money in the Grave | The Best in the World Pack | 2019 | 72 | 68 | 80 | b,f | S,U | Rick Ross
Poetic Justice | good kid, m.A.A.d city (Kendrick Lamar) | 2012 | 72 | 86 | 40 | s,f | S | Kendrick Lamar
Going Bad | Championships (Meek Mill) | 2019 | 72 | 70 | 85 | b,f | S | Meek Mill
IDGAF | For All the Dogs | 2023 | 72 | 64 | 92 | b,f |  | Yeat
What's Next | Scary Hours 2 | 2021 | 70 | 70 | 80 | b | O,S
Slime You Out | For All the Dogs | 2023 | 70 | 58 | 40 | l,s,f | S | SZA
Tuesday | Tuesday (ILoveMakonnen) | 2014 | 68 | 66 | 45 | s,f | S,U | ILoveMakonnen
Blessings | Dark Sky Paradise (Big Sean) | 2015 | 68 | 66 | 60 | f | S | Big Sean
Make Me Proud | Take Care | 2011 | 66 | 66 | 65 | f | S | Nicki Minaj
Portland | More Life | 2017 | 66 | 66 | 72 | l,f | S | Quavo, Travis Scott
All Me | Nothing Was the Same | 2013 | 66 | 70 | 78 | b,f | S | 2 Chainz, Big Sean
Houstatlantavegas | So Far Gone | 2009 | 62 | 76 | 40 | s,d | U
Successful | So Far Gone | 2009 | 62 | 72 | 45 | s,f | S | Trey Songz, Lil Wayne
From Time | Nothing Was the Same | 2013 | 62 | 82 | 30 | s,d,f |  | Jhené Aiko
Free Smoke | More Life | 2017 | 62 | 74 | 82 | i,b | O
Don't Matter to Me | Scorpion | 2018 | 62 | 70 | 40 | s,f | S | Michael Jackson
Chicago Freestyle | Dark Lane Demo Tapes | 2020 | 62 | 66 | 45 | s,f |  | Giveon
Rich Baby Daddy | For All the Dogs | 2023 | 62 | 58 | 85 | b,f |  | Sexyy Red, SZA
Sticky | Honestly, Nevermind | 2022 | 62 | 64 | 88 | b
Jungle | If You're Reading This It's Too Late | 2015 | 60 | 82 | 25 | s,d
Fancy | Thank Me Later | 2010 | 60 | 72 | 65 | f | S | T.I., Swizz Beatz
Virginia Beach | For All the Dogs | 2023 | 60 | 74 | 45 | i,s | O
Lord Knows | Take Care | 2011 | 58 | 80 | 82 | b,d,f |  | Rick Ross
Feel No Ways | Views | 2016 | 58 | 76 | 45 | s,d
Do Not Disturb | More Life | 2017 | 58 | 78 | 40 | o,d | C
Shot for Me | Take Care | 2011 | 55 | 74 | 30 | s,d
8am in Charlotte | For All the Dogs | 2023 | 55 | 74 | 65 | d
Karaoke | Thank Me Later | 2010 | 52 | 70 | 35 | i,s,d
Buried Alive Interlude | Take Care | 2011 | 52 | 78 | 40 | d,f |  | Kendrick Lamar
The Remorse | Certified Lover Boy | 2021 | 50 | 72 | 35 | o,d | C
Redemption | Views | 2016 | 45 | 68 | 30 | s,d
Wants and Needs | Scary Hours 2 | 2021 | 72 | 72 | 77 | b,f | S | Lil Baby
Girls Want Girls | Certified Lover Boy | 2021 | 70 | 58 | 60 | f,s | S | Lil Baby
`);

const KENDRICK = parseRows('kendrick-lamar', 'Kendrick Lamar', `
Sherane a.k.a Master Splinter's Daughter | good kid, m.A.A.d city | 2012 | 45 | 90 | 55 | i,d | O
Backseat Freestyle | good kid, m.A.A.d city | 2012 | 75 | 85 | 88 | b | S
The Art of Peer Pressure | good kid, m.A.A.d city | 2012 | 45 | 90 | 62 | d |
Money Trees | good kid, m.A.A.d city | 2012 | 92 | 95 | 58 | s,f | | Jay Rock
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
Alright | To Pimp a Butterfly | 2015 | 85 | 98 | 80 | l,b | S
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
# Round 7: more songs, written from memory (not checked against a store catalog).
Like That | We Don't Trust You (Future & Metro Boomin) | 2024 | 90 | 82 | 88 | b,f | S | Future, Metro Boomin
All the Stars | Black Panther: The Album | 2018 | 88 | 80 | 60 | l,s,f | S | SZA
Bitch, Don't Kill My Vibe | good kid, m.A.A.d city | 2012 | 84 | 88 | 55 | l,s | S
Bad Blood | 1989 (Taylor Swift) | 2015 | 82 | 60 | 72 | l,f | S,U | Taylor Swift
Euphoria | Euphoria | 2024 | 82 | 88 | 78 | b | S
Fuckin' Problems | Long.Live.A$AP (A$AP Rocky) | 2012 | 80 | 74 | 82 | b,f | S | A$AP Rocky, Drake, 2 Chainz
Goosebumps | Birds in the Trap Sing McKnight (Travis Scott) | 2016 | 78 | 72 | 72 | l,f | S | Travis Scott
King's Dead | Black Panther: The Album | 2018 | 74 | 76 | 85 | b,f | S | Jay Rock, Future, James Blake
Family Ties | The Melodic Blue (Baby Keem) | 2021 | 75 | 82 | 92 | b,f | S | Baby Keem
Meet the Grahams | Meet the Grahams | 2024 | 74 | 86 | 60 | d | S
Control | Control (Big Sean) | 2013 | 72 | 86 | 85 | b,f | U | Big Sean, Jay Electronica
Pray for Me | Black Panther: The Album | 2018 | 72 | 66 | 70 | l,f | S | The Weeknd
Collard Greens | Oxymoron (ScHoolboy Q) | 2014 | 68 | 74 | 80 | b,f | S | ScHoolboy Q
A.D.H.D | Section.80 | 2011 | 68 | 86 | 50 | s,d | S
Freedom | Lemonade (Beyoncé) | 2016 | 66 | 82 | 82 | b,f | S | Beyoncé
Father Time | Mr. Morale & the Big Steppers | 2022 | 62 | 84 | 50 | s,f |  | Sampha
How Much a Dollar Cost | To Pimp a Butterfly | 2015 | 62 | 92 | 30 | s,d,f |  | James Fauntleroy, Ronald Isley
Don't Wanna Know | Don't Wanna Know (Maroon 5) | 2016 | 62 | 50 | 55 | f | S,U | Maroon 5
PRIDE. | DAMN. | 2017 | 62 | 86 | 25 | s,d
hey now | GNX | 2024 | 62 | 74 | 78 | b,f | U | Dody6
reincarnated | GNX | 2024 | 62 | 84 | 55 | d
Mona Lisa | Tha Carter V (Lil Wayne) | 2018 | 62 | 76 | 60 | d,f |  | Lil Wayne
New Freezer | The World Is Yours (Rich the Kid) | 2017 | 62 | 58 | 80 | b,f | S,U | Rich the Kid
Doves in the Wind | Ctrl (SZA) | 2017 | 60 | 74 | 45 | s,f |  | SZA
HiiiPoWeR | Section.80 | 2011 | 60 | 82 | 72 | o,l | C,S
Hood Politics | To Pimp a Butterfly | 2015 | 58 | 88 | 62 | d
Complexion (A Zulu Love) | To Pimp a Butterfly | 2015 | 58 | 88 | 45 | s,d,f |  | Rapsody
Silent Hill | Mr. Morale & the Big Steppers | 2022 | 58 | 66 | 62 | f |  | Kodak Black
peekaboo | GNX | 2024 | 58 | 70 | 80 | b,f |  | AzChike
The Hillbillies | The Hillbillies | 2023 | 58 | 72 | 70 | f | S,U | Baby Keem
The Recipe | good kid, m.A.A.d city | 2012 | 56 | 72 | 60 | f | S | Dr. Dre
FEEL. | DAMN. | 2017 | 55 | 86 | 55 | d
Institutionalized | To Pimp a Butterfly | 2015 | 55 | 84 | 50 | d,f |  | Bilal, Anna Wise, Snoop Dogg
Momma | To Pimp a Butterfly | 2015 | 55 | 86 | 55 | d
We Cry Together | Mr. Morale & the Big Steppers | 2022 | 55 | 78 | 70 | d,f |  | Taylour Paige
Rigamortis | Section.80 | 2011 | 55 | 80 | 90 | b,d
GOD. | DAMN. | 2017 | 52 | 74 | 50 | s,d
For Free? (Interlude) | To Pimp a Butterfly | 2015 | 52 | 80 | 75 | d
Auntie Diaries | Mr. Morale & the Big Steppers | 2022 | 52 | 80 | 30 | s,d
man at the garden | GNX | 2024 | 52 | 76 | 45 | d,s
dodger blue | GNX | 2024 | 52 | 68 | 50 | s,f | U | Wallie the Sensei, Siete7x, Roddy Ricch
Nosetalgia | My Name Is My Name (Pusha T) | 2013 | 52 | 82 | 65 | d,f |  | Pusha T
YAH. | DAMN. | 2017 | 50 | 72 | 35 | s,d
LUST. | DAMN. | 2017 | 50 | 74 | 45 | s,d
untitled 07 (levitate) | untitled unmastered. | 2016 | 50 | 80 | 60 | d | U
Ronald Reagan Era | Section.80 | 2011 | 50 | 78 | 80 | b,d | U
Keisha's Song (Her Pain) | Section.80 | 2011 | 48 | 80 | 30 | s,d,f |  | Ashtro Bot
Fuck Your Ethnicity | Section.80 | 2011 | 48 | 76 | 60 | i,d | O
Ignorance Is Bliss | Overly Dedicated | 2010 | 45 | 74 | 55 | d | U
Black Boy Fly | good kid, m.A.A.d city | 2012 | 45 | 78 | 40 | s,d
heart pt. 6 | GNX | 2024 | 45 | 72 | 35 | o,d
Mother I Sober | Mr. Morale & the Big Steppers | 2022 | 45 | 84 | 20 | s,d,f |  | Beth Gibbons
Kush & Corinthians | Section.80 | 2011 | 40 | 72 | 35 | s,d,f |  | BJ the Chicago Kid
`);

const TRAVIS_SCOTT = parseRows('travis-scott', 'Travis Scott', `
Days Before Rodeo: The Prayer | Days Before Rodeo | 2014 | 40 | 85 | 60 | i,d | O
Drugs You Should Try It | Days Before Rodeo | 2014 | 45 | 85 | 45 | s,d |
Skyfall | Days Before Rodeo | 2014 | 45 | 80 | 80 | b,f | | Young Thug
Oh My Dis Side | Rodeo | 2015 | 55 | 85 | 68 | i,f,d | | Quavo
3500 | Rodeo | 2015 | 60 | 82 | 72 | l,f | S | Future, 2 Chainz
Wasted | Rodeo | 2015 | 50 | 75 | 80 | b,f | | Juicy J
90210 | Rodeo | 2015 | 72 | 92 | 55 | s,f | | Kacy Hill
Pray 4 Love | Rodeo | 2015 | 50 | 85 | 55 | s,f,d | | The Weeknd
Nightcrawler | Rodeo | 2015 | 60 | 85 | 85 | b,f | | Swae Lee, Chief Keef
Antidote | Rodeo | 2015 | 88 | 85 | 85 | l,b | S
Impossible | Rodeo | 2015 | 45 | 82 | 50 | s,d |
Maria I'm Drunk | Rodeo | 2015 | 50 | 80 | 55 | s,f | | Justin Bieber, Young Thug
I Can Tell | Rodeo | 2015 | 40 | 80 | 70 | d |
Apple Pie | Rodeo | 2015 | 50 | 88 | 55 | o,d | C
the ends | Birds in the Trap Sing McKnight | 2016 | 50 | 90 | 62 | i,f,d | O | André 3000
way back | Birds in the Trap Sing McKnight | 2016 | 45 | 85 | 60 | d |
coordinate | Birds in the Trap Sing McKnight | 2016 | 55 | 82 | 78 | b,d |
through the late night | Birds in the Trap Sing McKnight | 2016 | 55 | 80 | 58 | s,f | | Kid Cudi
beibs in the trap | Birds in the Trap Sing McKnight | 2016 | 60 | 80 | 62 | s,f | | NAV
goosebumps | Birds in the Trap Sing McKnight | 2016 | 93 | 90 | 75 | l,f | S | Kendrick Lamar
first take | Birds in the Trap Sing McKnight | 2016 | 40 | 75 | 45 | s,f | | Bryson Tiller
pick up the phone | Birds in the Trap Sing McKnight | 2016 | 80 | 80 | 75 | l,f | S | Young Thug, Quavo
lose | Birds in the Trap Sing McKnight | 2016 | 40 | 82 | 50 | s,d |
guidance | Birds in the Trap Sing McKnight | 2016 | 35 | 78 | 55 | o,d |
wonderful | Birds in the Trap Sing McKnight | 2016 | 50 | 82 | 50 | o,s,f | C | The Weeknd
STARGAZING | Astroworld | 2018 | 82 | 92 | 78 | i,b | O
CAROUSEL | Astroworld | 2018 | 65 | 85 | 72 | d |
SICKO MODE | Astroworld | 2018 | 99 | 92 | 92 | l,b,f | S | Drake
STOP TRYING TO BE GOD | Astroworld | 2018 | 60 | 95 | 50 | s,d |
NO BYSTANDERS | Astroworld | 2018 | 72 | 80 | 92 | b |
SKELETONS | Astroworld | 2018 | 55 | 85 | 62 | d |
WAKE UP | Astroworld | 2018 | 68 | 85 | 58 | s |
ASTROTHUNDER | Astroworld | 2018 | 50 | 85 | 45 | s,d |
YOSEMITE | Astroworld | 2018 | 72 | 82 | 70 | l |
BUTTERFLY EFFECT | Astroworld | 2018 | 88 | 85 | 72 | l | S
COFFEE BEAN | Astroworld | 2018 | 45 | 88 | 52 | o,d | C
HIGHEST IN THE ROOM | Highest in the Room | 2019 | 90 | 82 | 70 | l | S
FRANCHISE | Franchise | 2020 | 68 | 72 | 82 | l,b,f | S | Young Thug, M.I.A.
HYAENA | Utopia | 2023 | 50 | 85 | 78 | i | O
MODERN JAM | Utopia | 2023 | 50 | 78 | 75 | f | | Teezo Touchdown
MY EYES | Utopia | 2023 | 78 | 92 | 60 | s,o |
GOD'S COUNTRY | Utopia | 2023 | 50 | 80 | 88 | b |
MELTDOWN | Utopia | 2023 | 75 | 80 | 88 | b,f | | Drake
FE!N | Utopia | 2023 | 92 | 85 | 95 | l,b,f | S | Playboi Carti
DELRESTO (ECHOES) | Utopia | 2023 | 60 | 82 | 65 | f | | Beyoncé
I KNOW ? | Utopia | 2023 | 80 | 80 | 60 | l,s | S
K-POP | Utopia | 2023 | 72 | 70 | 75 | l,f | S | Bad Bunny, The Weeknd
TELEKINESIS | Utopia | 2023 | 55 | 88 | 50 | s,o,f,d | | SZA, Future
TIL FURTHER NOTICE | Utopia | 2023 | 50 | 85 | 50 | o,f,d | C | James Blake, 21 Savage
# Round 7: more songs, written from memory (not checked against a store catalog).
Upper Echelon | Owl Pharaoh | 2013 | 62 | 70 | 82 | b,f,d | S | T.I., 2 Chainz
Uptown | Owl Pharaoh | 2013 | 48 | 68 | 75 | f,d | U | A$AP Ferg
Mamacita | Days Before Rodeo | 2014 | 64 | 74 | 72 | f |  | Rich Homie Quan, Young Thug
Quintana Pt. 2 | Days Before Rodeo | 2014 | 50 | 72 | 78 | b,d
Don't Play | Days Before Rodeo | 2014 | 55 | 72 | 76 | f,d |  | The 1975, Big Sean
Sloppy Toppy | Days Before Rodeo | 2014 | 45 | 66 | 80 | b,d,f | U | Migos, Peewee Longway
Basement Freestyle | Days Before Rodeo | 2014 | 52 | 74 | 85 | b,d
BACC | Days Before Rodeo | 2014 | 40 | 68 | 55 | d,o | U
Pornography | Rodeo | 2015 | 55 | 74 | 65 | i | O
Piss on Your Grave | Rodeo | 2015 | 55 | 72 | 85 | b,f |  | Kanye West
Flying High | Rodeo | 2015 | 48 | 72 | 45 | s,d,f |  | Toro y Moi
sdp interlude | Birds in the Trap Sing McKnight | 2016 | 58 | 72 | 55 | s,d
sweet sweet | Birds in the Trap Sing McKnight | 2016 | 50 | 68 | 60 | d
outside | Birds in the Trap Sing McKnight | 2016 | 52 | 70 | 78 | b,f,d |  | 21 Savage
Modern Slavery | Huncho Jack, Jack Huncho | 2017 | 40 | 62 | 70 | i,f,d | O,U | Quavo
Dubai Shit | Huncho Jack, Jack Huncho | 2017 | 48 | 62 | 75 | f,d | U | Quavo, Offset
R.I.P. SCREW | Astroworld | 2018 | 55 | 74 | 55 | s,d,f |  | Swae Lee
5% TINT | Astroworld | 2018 | 58 | 76 | 72 | d
NC-17 | Astroworld | 2018 | 50 | 68 | 74 | f,d |  | 21 Savage
WHO? WHAT! | Astroworld | 2018 | 52 | 70 | 82 | b,f |  | Quavo, Takeoff
HOUSTONFORNICATION | Astroworld | 2018 | 50 | 70 | 65 | d
CAN'T SAY | Astroworld | 2018 | 54 | 70 | 70 | f,d |  | Don Toliver
THANK GOD | Utopia | 2023 | 55 | 72 | 72 | d
SIRENS | Utopia | 2023 | 52 | 72 | 60 | d
TOPIA TWINS | Utopia | 2023 | 60 | 70 | 82 | b,f |  | Rob49, 21 Savage
CIRCUS MAXIMUS | Utopia | 2023 | 56 | 74 | 85 | b,f |  | The Weeknd, Swae Lee
PARASAIL | Utopia | 2023 | 45 | 68 | 40 | s,f,d |  | Yung Lean, Dave Chappelle
SKITZO | Utopia | 2023 | 50 | 68 | 70 | f,d |  | Young Thug
LOST FOREVER | Utopia | 2023 | 48 | 70 | 60 | f,d |  | Westside Gunn
LOOOVE | Utopia | 2023 | 48 | 66 | 65 | f,d |  | Kid Cudi
OUT WEST | JACKBOYS | 2019 | 76 | 70 | 82 | b,f | S | Young Thug
GATTI | JACKBOYS | 2019 | 62 | 66 | 85 | b,f |  | Pop Smoke
THE SCOTTS | THE SCOTTS | 2020 | 74 | 66 | 70 | l,f | S | Kid Cudi
Watch | Watch | 2018 | 55 | 62 | 80 | b,f | S | Lil Uzi Vert, Kanye West
ESCAPE PLAN | ESCAPE PLAN | 2021 | 62 | 64 | 75 | l | S
MAFIA | MAFIA | 2021 | 52 | 62 | 70 | l | S,U
4X4 | 4X4 | 2024 | 70 | 62 | 85 | l,b | S
Love Galore | Ctrl (SZA) | 2017 | 82 | 82 | 45 | s,f | S | SZA
Portland | More Life (Drake) | 2017 | 70 | 70 | 70 | f |  | Drake, Quavo
Know No Better | Know No Better (Major Lazer) | 2017 | 62 | 60 | 70 | f | S | Major Lazer, Camila Cabello, Quavo
Ghostface Killers | Without Warning (21 Savage, Offset & Metro Boomin) | 2017 | 66 | 74 | 80 | b,f |  | 21 Savage, Offset, Metro Boomin
Niagara Falls (Foot or 2) | Heroes & Villains (Metro Boomin) | 2022 | 62 | 72 | 70 | f | U | Metro Boomin, 21 Savage
Raindrops (Insane) | Heroes & Villains (Metro Boomin) | 2022 | 55 | 70 | 55 | s,f |  | Metro Boomin
Type Shit | We Don't Trust You (Future & Metro Boomin) | 2024 | 70 | 72 | 85 | b,f |  | Future, Metro Boomin, Playboi Carti
ZEZE | Dying to Live (Kodak Black) | 2018 | 80 | 65 | 72 | l,f | S | Kodak Black, Offset
Dark Knight Dummo | Dark Knight Dummo (Trippie Redd) | 2017 | 68 | 64 | 82 | b,f | S,U | Trippie Redd
Trance | Heroes & Villains (Metro Boomin) | 2022 | 74 | 74 | 58 | f,s |  | Metro Boomin, Young Thug
`);

const J_COLE = parseRows('j-cole', 'J. Cole', `
Dollar and a Dream III | Cole World: The Sideline Story | 2011 | 50 | 85 | 62 | i,d |
Can't Get Enough | Cole World: The Sideline Story | 2011 | 62 | 70 | 72 | l,f | S | Trey Songz
Lights Please | Cole World: The Sideline Story | 2011 | 60 | 85 | 58 | s |
Mr. Nice Watch | Cole World: The Sideline Story | 2011 | 50 | 72 | 80 | b,f | | Jay-Z
Cole World | Cole World: The Sideline Story | 2011 | 45 | 82 | 70 | d |
In the Morning | Cole World: The Sideline Story | 2011 | 55 | 80 | 60 | s,f | | Drake
Lost Ones | Cole World: The Sideline Story | 2011 | 50 | 90 | 55 | s,d |
Nobody's Perfect | Cole World: The Sideline Story | 2011 | 55 | 75 | 58 | s,f | S | Missy Elliott
Work Out | Cole World: The Sideline Story | 2011 | 82 | 72 | 72 | l | S
Villuminati | Born Sinner | 2013 | 50 | 85 | 78 | i,d | O
Land of the Snakes | Born Sinner | 2013 | 50 | 82 | 80 | b |
Power Trip | Born Sinner | 2013 | 85 | 82 | 58 | l,s,f | S | Miguel
Runaway | Born Sinner | 2013 | 40 | 82 | 55 | s,d |
She Knows | Born Sinner | 2013 | 62 | 80 | 62 | s,f | S | Amber Coffman
Forbidden Fruit | Born Sinner | 2013 | 55 | 85 | 65 | f | | Kendrick Lamar
Crooked Smile | Born Sinner | 2013 | 78 | 82 | 62 | l,f | S | TLC
Let Nas Down | Born Sinner | 2013 | 45 | 92 | 55 | s,d |
Born Sinner | Born Sinner | 2013 | 45 | 85 | 60 | o,f | C | James Fauntleroy
January 28th | 2014 Forest Hills Drive | 2014 | 65 | 88 | 70 | i |
Wet Dreamz | 2014 Forest Hills Drive | 2014 | 85 | 85 | 72 | l | S
03' Adolescence | 2014 Forest Hills Drive | 2014 | 60 | 92 | 55 | s,d |
A Tale of 2 Citiez | 2014 Forest Hills Drive | 2014 | 75 | 88 | 90 | b |
Fire Squad | 2014 Forest Hills Drive | 2014 | 72 | 88 | 85 | b |
St. Tropez | 2014 Forest Hills Drive | 2014 | 45 | 82 | 50 | s,d |
No Role Modelz | 2014 Forest Hills Drive | 2014 | 96 | 88 | 78 | l,b | S
Hello | 2014 Forest Hills Drive | 2014 | 45 | 82 | 50 | s,d |
Apparently | 2014 Forest Hills Drive | 2014 | 80 | 88 | 58 | l,s | S
Love Yourz | 2014 Forest Hills Drive | 2014 | 85 | 95 | 55 | s,o |
Note to Self | 2014 Forest Hills Drive | 2014 | 30 | 75 | 55 | o | C
For Whom the Bell Tolls | 4 Your Eyez Only | 2016 | 40 | 80 | 40 | i,s | O
Immortal | 4 Your Eyez Only | 2016 | 60 | 85 | 80 | b,d |
Deja Vu | 4 Your Eyez Only | 2016 | 68 | 78 | 60 | l,s | S
Ville Mentality | 4 Your Eyez Only | 2016 | 40 | 85 | 45 | s,d |
Neighbors | 4 Your Eyez Only | 2016 | 70 | 88 | 72 | l,d |
4 Your Eyez Only | 4 Your Eyez Only | 2016 | 50 | 92 | 55 | o,d | C
KOD | KOD | 2018 | 65 | 80 | 82 | i,b |
The Cut Off | KOD | 2018 | 45 | 78 | 55 | s,f | | kiLL edward
ATM | KOD | 2018 | 72 | 80 | 88 | l,b | S
Kevin's Heart | KOD | 2018 | 72 | 80 | 62 | l,s | S
FRIENDS | KOD | 2018 | 45 | 82 | 55 | f,o | | kiLL edward
1985 (Intro to The Fall Off) | KOD | 2018 | 55 | 85 | 65 | o,d | C
Middle Child | Middle Child | 2019 | 92 | 82 | 80 | l,b | S
95 South | The Off-Season | 2021 | 65 | 85 | 85 | i,b | O
Amari | The Off-Season | 2021 | 62 | 80 | 80 | b |
My Life | The Off-Season | 2021 | 75 | 82 | 80 | b,f | | 21 Savage, Morray
Applying Pressure | The Off-Season | 2021 | 50 | 88 | 78 | b,d |
100 Mil' | The Off-Season | 2021 | 50 | 80 | 72 | f | | Bas
Pride Is the Devil | The Off-Season | 2021 | 72 | 85 | 62 | s,f | | Lil Baby
The Climb Back | The Off-Season | 2021 | 65 | 88 | 78 | l,b | S
Hunger on Hillside | The Off-Season | 2021 | 40 | 85 | 50 | o,f,d | C | Bas
# Round 7: more songs, written from memory (not checked against a store catalog).
Who Dat | Cole World: The Sideline Story | 2010 | 60 | 66 | 80 | l,b | S,U
Rise and Shine | Cole World: The Sideline Story | 2011 | 45 | 72 | 75 | d
God's Gift | Cole World: The Sideline Story | 2011 | 45 | 70 | 60 | d
Sideline Story | Cole World: The Sideline Story | 2011 | 52 | 74 | 65 | d
Never Told | Cole World: The Sideline Story | 2011 | 42 | 66 | 45 | s,d
Trouble | Born Sinner | 2013 | 45 | 70 | 72 | d
Rich Ni**az | Born Sinner | 2013 | 45 | 70 | 55 | d
Where's Jermaine? | Born Sinner | 2013 | 42 | 72 | 50 | d
Miss America | Born Sinner | 2013 | 50 | 72 | 70 | d | S
New York Times | Born Sinner | 2013 | 45 | 66 | 72 | f,d | U | 50 Cent, Bas
G.O.M.D. | 2014 Forest Hills Drive | 2014 | 76 | 80 | 80 | b
She's Mine Pt. 1 | 4 Your Eyez Only | 2016 | 55 | 74 | 25 | s
Change | 4 Your Eyez Only | 2016 | 55 | 78 | 50 | s,d
Foldin Clothes | 4 Your Eyez Only | 2016 | 50 | 66 | 45 | s,d
She's Mine Pt. 2 | 4 Your Eyez Only | 2016 | 52 | 74 | 30 | s,d
Photograph | KOD | 2018 | 55 | 70 | 50 | s,d
Motiv8 | KOD | 2018 | 60 | 70 | 82 | b
BRACKETS | KOD | 2018 | 50 | 72 | 55 | d
Window Pain (Outro) | KOD | 2018 | 45 | 72 | 40 | o,d
Punchin' the Clock | The Off-Season | 2021 | 50 | 72 | 78 | b,d
Let Go My Hand | The Off-Season | 2021 | 52 | 76 | 45 | s,f |  | Bas, 6LACK
Close | The Off-Season | 2021 | 48 | 74 | 55 | d
7 Minute Drill | Might Delete Later | 2024 | 74 | 60 | 85 | b
Pi | Might Delete Later | 2024 | 50 | 70 | 82 | b,f | U | Daylyt, Ab-Soul
H.Y.B. | Might Delete Later | 2024 | 55 | 66 | 75 | f |  | Bas, Central Cee
Down Bad | Revenge of the Dreamers III (Dreamville) | 2019 | 66 | 76 | 85 | b,f | S | Dreamville, JID, Bas, EarthGang, Young Nudy
Sacrifices | Revenge of the Dreamers III (Dreamville) | 2019 | 58 | 82 | 60 | f,o | U | Dreamville, EarthGang, Smino, Saba
Stick | D-Day: A Gangsta Grillz Mixtape (Dreamville) | 2022 | 50 | 66 | 88 | b,f | S,U | Dreamville, JID, Kenny Mason, Sheck Wes
Planez | Late Nights (Jeremih) | 2015 | 76 | 68 | 40 | s,f | S | Jeremih
Pretty Little Fears | East Atlanta Love Letter (6LACK) | 2018 | 60 | 72 | 35 | s,f | S | 6LACK
A Lot | I Am > I Was (21 Savage) | 2018 | 80 | 86 | 50 | f | S | 21 Savage
Family and Loyalty | One of the Best Yet (Gang Starr) | 2019 | 52 | 80 | 55 | f,d | S,U | Gang Starr
Johnny P's Caddy | Tana Talk 4 (Benny the Butcher) | 2022 | 50 | 80 | 65 | f,d | S | Benny the Butcher
Off Deez | DiCaprio 2 (JID) | 2018 | 58 | 82 | 92 | b,f |  | JID
Shea Butter Baby | Shea Butter Baby (Ari Lennox) | 2019 | 55 | 72 | 35 | s,f | S,U | Ari Lennox
First Person Shooter | For All the Dogs (Drake) | 2023 | 88 | 75 | 82 | l,b,f | S | Drake
Jodeci Freestyle | Care Package (Drake) | 2013 | 60 | 76 | 60 | f,d | U | Drake
All My Life | Almost Healed (Lil Durk) | 2023 | 80 | 70 | 60 | l,f | S | Lil Durk
Grippy | From a Birds Eye View (Cordae) | 2022 | 50 | 70 | 80 | b,f | S | Cordae
Boblo Boat | Book of Ryan (Royce da 5'9") | 2018 | 45 | 74 | 50 | f,d |  | Royce da 5'9"
Snow on tha Bluff | Snow on tha Bluff | 2020 | 50 | 66 | 40 | s,d | S,U
Too Deep for the Intro | Friday Night Lights | 2010 | 50 | 80 | 55 | i,d | U
Before I'm Gone | Friday Night Lights | 2010 | 48 | 78 | 60 | d | U
Grown Simba | The Warm Up | 2009 | 45 | 76 | 72 | d | U
`);

const EMINEM = parseRows('eminem', 'Eminem', `
My Name Is | The Slim Shady LP | 1999 | 92 | 85 | 78 | i,l,b | S
Guilty Conscience | The Slim Shady LP | 1999 | 75 | 88 | 72 | l,f | S | Dr. Dre
Rock Bottom | The Slim Shady LP | 1999 | 40 | 88 | 50 | s,d |
Bad Meets Evil | The Slim Shady LP | 1999 | 45 | 82 | 75 | f,d | | Royce da 5'9"
Stan | The Marshall Mathers LP | 2000 | 97 | 98 | 55 | l,s,f | S | Dido
The Way I Am | The Marshall Mathers LP | 2000 | 85 | 92 | 80 | l,b | S
The Real Slim Shady | The Marshall Mathers LP | 2000 | 97 | 88 | 88 | l,b | S
Remember Me? | The Marshall Mathers LP | 2000 | 45 | 80 | 85 | b,f | | RBX, Sticky Fingaz
I'm Back | The Marshall Mathers LP | 2000 | 55 | 85 | 82 | b,d |
Marshall Mathers | The Marshall Mathers LP | 2000 | 45 | 88 | 60 | s,d |
Criminal | The Marshall Mathers LP | 2000 | 50 | 88 | 78 | o,d | C
White America | The Eminem Show | 2002 | 75 | 90 | 85 | i,b |
Cleanin' Out My Closet | The Eminem Show | 2002 | 88 | 90 | 72 | l | S
Say Goodbye Hollywood | The Eminem Show | 2002 | 45 | 88 | 58 | s,d |
Without Me | The Eminem Show | 2002 | 97 | 88 | 90 | l,b | S
Sing for the Moment | The Eminem Show | 2002 | 80 | 88 | 68 | l | S
Superman | The Eminem Show | 2002 | 72 | 72 | 55 | s,f | S | Dina Rae
'Till I Collapse | The Eminem Show | 2002 | 95 | 92 | 92 | b,f,o | | Nate Dogg
Lose Yourself | 8 Mile | 2002 | 99 | 98 | 90 | l,b | S
Never Enough | Encore | 2004 | 45 | 72 | 80 | b,f | | 50 Cent, Nate Dogg
Like Toy Soldiers | Encore | 2004 | 75 | 85 | 62 | l | S
Mosh | Encore | 2004 | 55 | 88 | 80 | b,d |
Mockingbird | Encore | 2004 | 88 | 90 | 45 | s,o | S
3 a.m. | Relapse | 2009 | 62 | 78 | 82 | i,b | S
Beautiful | Relapse | 2009 | 62 | 85 | 50 | s,o | S
Crack a Bottle | Relapse | 2009 | 72 | 70 | 80 | b,f | S | Dr. Dre, 50 Cent
Cold Wind Blows | Recovery | 2010 | 50 | 82 | 82 | i,d | O
Going Through Changes | Recovery | 2010 | 55 | 88 | 60 | s,d |
Not Afraid | Recovery | 2010 | 92 | 82 | 80 | l,b | S
No Love | Recovery | 2010 | 72 | 80 | 85 | b,f | S | Lil Wayne
Space Bound | Recovery | 2010 | 60 | 88 | 50 | s,d | S
Cinderella Man | Recovery | 2010 | 50 | 80 | 85 | b |
Love the Way You Lie | Recovery | 2010 | 98 | 85 | 62 | l,s,f | S | Rihanna
You're Never Over | Recovery | 2010 | 40 | 82 | 65 | o,d |
Bad Guy | The Marshall Mathers LP 2 | 2013 | 50 | 92 | 70 | i,d | O
Berzerk | The Marshall Mathers LP 2 | 2013 | 75 | 80 | 92 | l,b | S
Survival | The Marshall Mathers LP 2 | 2013 | 65 | 75 | 90 | b | S
Rap God | The Marshall Mathers LP 2 | 2013 | 95 | 90 | 88 | l,b | S
The Monster | The Marshall Mathers LP 2 | 2013 | 92 | 80 | 72 | l,f | S | Rihanna
Love Game | The Marshall Mathers LP 2 | 2013 | 40 | 72 | 75 | f |  | Kendrick Lamar
Headlights | The Marshall Mathers LP 2 | 2013 | 65 | 85 | 55 | s,f | S | Nate Ruess
Evil Twin | The Marshall Mathers LP 2 | 2013 | 40 | 88 | 78 | o,d | C
Walk on Water | Revival | 2017 | 60 | 60 | 45 | l,s,f | S | Beyoncé
The Ringer | Kamikaze | 2018 | 60 | 85 | 85 | i,b | O
Lucky You | Kamikaze | 2018 | 70 | 82 | 88 | b,f | | Joyner Lucas
Venom | Kamikaze | 2018 | 75 | 72 | 85 | b,o | S,C
Premonition (Intro) | Music to Be Murdered By | 2020 | 40 | 82 | 75 | i,d | O
Godzilla | Music to Be Murdered By | 2020 | 90 | 80 | 95 | l,b,f | S | Juice WRLD
Houdini | The Death of Slim Shady (Coup de Grâce) | 2024 | 82 | 70 | 82 | l,b | S
Somebody Save Me | The Death of Slim Shady (Coup de Grâce) | 2024 | 55 | 78 | 50 | o,s,f | C | Jelly Roll
# Round 7: more songs, written from memory (not checked against a store catalog).
Just Lose It | Encore | 2004 | 80 | 62 | 80 | l,b | S
Ass Like That | Encore | 2004 | 66 | 55 | 70 | l | S
Evil Deeds | Encore | 2004 | 40 | 66 | 70 | i,d
Forgot About Dre | 2001 (Dr. Dre) | 1999 | 92 | 90 | 85 | b,f | S | Dr. Dre
Smack That | Konvicted (Akon) | 2006 | 88 | 65 | 80 | b,f | S | Akon
I Need a Doctor | I Need a Doctor (Dr. Dre) | 2011 | 85 | 75 | 60 | s,f | S,U | Dr. Dre, Skylar Grey
Lighters | Hell: The Sequel (Bad Meets Evil) | 2011 | 82 | 62 | 50 | s,f | S | Royce da 5'9", Bruno Mars
Fast Lane | Hell: The Sequel (Bad Meets Evil) | 2011 | 72 | 72 | 88 | b,f | S | Royce da 5'9"
Love the Way You Lie (Part II) | Loud (Rihanna) | 2010 | 72 | 72 | 40 | s,f | S | Rihanna
Airplanes, Part II | B.o.B Presents: The Adventures of Bobby Ray (B.o.B) | 2010 | 70 | 70 | 55 | f | U | B.o.B, Hayley Williams
Drop the World | Rebirth (Lil Wayne) | 2009 | 75 | 68 | 82 | b,f | S | Lil Wayne
Forever | More Than a Game (Drake) | 2009 | 84 | 80 | 85 | b,f | S,U | Drake, Kanye West, Lil Wayne
Renegade | The Blueprint (Jay-Z) | 2001 | 78 | 92 | 75 | f |  | Jay-Z
Patiently Waiting | Get Rich or Die Tryin' (50 Cent) | 2003 | 65 | 80 | 70 | f |  | 50 Cent
Killshot | Killshot | 2018 | 82 | 72 | 85 | b | S
When I'm Gone | Curtain Call: The Hits | 2005 | 82 | 80 | 50 | l,s | S
Shake That | Curtain Call: The Hits | 2005 | 82 | 60 | 72 | l,f | S | Nate Dogg
River | Revival | 2017 | 76 | 60 | 50 | l,s,f | S | Ed Sheeran
We Made You | Relapse | 2009 | 72 | 50 | 75 | l | S
Fuel | The Death of Slim Shady (Coup de Grâce) | 2024 | 72 | 78 | 88 | b,f |  | JID
Tobey | The Death of Slim Shady (Coup de Grâce) | 2024 | 66 | 70 | 82 | b,f | S | Big Sean, BabyTron
Kings Never Die | Southpaw (Original Motion Picture Soundtrack) | 2015 | 62 | 66 | 75 | f | S,U | Gwen Stefani
Phenomenal | Southpaw (Original Motion Picture Soundtrack) | 2015 | 68 | 68 | 90 | b | S,U
Guts Over Fear | Shady XV | 2014 | 64 | 60 | 55 | s,f | S | Sia
Detroit vs. Everybody | Shady XV | 2014 | 64 | 76 | 82 | b,f | S,U | Royce da 5'9", Big Sean, Danny Brown, Dej Loaf, Trick-Trick
Homicide | Confessions of a Dangerous Mind (Logic) | 2019 | 68 | 70 | 95 | b,f | S | Logic
The Adventures of Moon Man & Slim Shady | The Adventures of Moon Man & Slim Shady (Kid Cudi) | 2020 | 52 | 62 | 70 | f | S,U | Kid Cudi
Role Model | The Slim Shady LP | 1999 | 60 | 80 | 72 | d
'97 Bonnie & Clyde | The Slim Shady LP | 1999 | 60 | 75 | 35 | s,d
My Fault | The Slim Shady LP | 1999 | 55 | 72 | 60 | d
Kill You | The Marshall Mathers LP | 2000 | 66 | 84 | 85 | b,i
Kim | The Marshall Mathers LP | 2000 | 66 | 82 | 95 | b,d
Drug Ballad | The Marshall Mathers LP | 2000 | 60 | 78 | 60 | d
Business | The Eminem Show | 2002 | 66 | 80 | 85 | b
Square Dance | The Eminem Show | 2002 | 60 | 82 | 80 | b,d
Soldier | The Eminem Show | 2002 | 55 | 76 | 78 | d
Hailie's Song | The Eminem Show | 2002 | 55 | 70 | 35 | s,d
Rabbit Run | 8 Mile | 2002 | 55 | 80 | 88 | b,d
Old Time's Sake | Relapse | 2009 | 52 | 62 | 70 | f,d | S,U | Dr. Dre
Legacy | The Marshall Mathers LP 2 | 2013 | 52 | 74 | 55 | s,d | U
Untouchable | Revival | 2017 | 52 | 58 | 80 | b,d | S
Fall | Kamikaze | 2018 | 66 | 68 | 70 | l | S,U
Darkness | Music to Be Murdered By | 2020 | 62 | 82 | 45 | s,d | S
Temporary | The Death of Slim Shady (Coup de Grâce) | 2024 | 58 | 72 | 35 | s,f,o |  | Skylar Grey
Infinite | Infinite | 1996 | 40 | 68 | 60 | i,d | U
`);

const JAY_Z = parseRows('jay-z', 'Jay-Z', `
Can't Knock the Hustle | Reasonable Doubt | 1996 | 62 | 90 | 68 | i,f | O,S | Mary J. Blige
Dead Presidents II | Reasonable Doubt | 1996 | 60 | 92 | 65 | d |
Feelin' It | Reasonable Doubt | 1996 | 52 | 88 | 55 | s,d,f | S | Mecca
Brooklyn's Finest | Reasonable Doubt | 1996 | 55 | 92 | 80 | b,d,f | | The Notorious B.I.G.
D'Evils | Reasonable Doubt | 1996 | 40 | 90 | 60 | d |
22 Two's | Reasonable Doubt | 1996 | 45 | 85 | 68 | d |
Regrets | Reasonable Doubt | 1996 | 38 | 88 | 45 | o,s,d | C
Hard Knock Life (Ghetto Anthem) | Vol. 2... Hard Knock Life | 1998 | 85 | 80 | 78 | l,b | S
Can I Get A... | Vol. 2... Hard Knock Life | 1998 | 68 | 72 | 80 | b,f | S | Amil, Ja Rule
Big Pimpin' | Vol. 3... Life and Times of S. Carter | 1999 | 88 | 82 | 80 | l,b,f | S | UGK
I Just Wanna Love U (Give It 2 Me) | The Dynasty: Roc La Familia | 2000 | 75 | 75 | 80 | l,b,f | S | Pharrell
This Can't Be Life | The Dynasty: Roc La Familia | 2000 | 42 | 90 | 50 | s,d,f | | Beanie Sigel, Scarface
The Ruler's Back | The Blueprint | 2001 | 50 | 88 | 62 | i,d | O
Takeover | The Blueprint | 2001 | 72 | 95 | 82 | b |
Izzo (H.O.V.A.) | The Blueprint | 2001 | 82 | 85 | 72 | l | S
Girls, Girls, Girls | The Blueprint | 2001 | 70 | 78 | 65 | l | S
U Don't Know | The Blueprint | 2001 | 52 | 90 | 80 | b,d |
Heart of the City (Ain't No Love) | The Blueprint | 2001 | 58 | 92 | 65 | d |
Song Cry | The Blueprint | 2001 | 65 | 92 | 45 | l,s | S
Renegade | The Blueprint | 2001 | 60 | 92 | 72 | f,d | | Eminem
Blueprint (Momma Loves Me) | The Blueprint | 2001 | 35 | 85 | 50 | o,d | C
A Dream | The Blueprint 2: The Gift & the Curse | 2002 | 40 | 82 | 55 | i,f | O | Faith Evans, The Notorious B.I.G.
'03 Bonnie & Clyde | The Blueprint 2: The Gift & the Curse | 2002 | 80 | 75 | 62 | l,s,f | S | Beyoncé
December 4th | The Black Album | 2003 | 65 | 92 | 65 | i |
What More Can I Say | The Black Album | 2003 | 55 | 88 | 72 | d |
Encore | The Black Album | 2003 | 70 | 85 | 85 | b |
Change Clothes | The Black Album | 2003 | 72 | 75 | 68 | l,f | S | Pharrell
Dirt Off Your Shoulder | The Black Album | 2003 | 88 | 85 | 82 | l,b | S
99 Problems | The Black Album | 2003 | 95 | 92 | 90 | l,b | S
Public Service Announcement | The Black Album | 2003 | 60 | 90 | 85 | b,d |
Allure | The Black Album | 2003 | 40 | 88 | 50 | s,d |
My 1st Song | The Black Album | 2003 | 40 | 88 | 60 | o,d | C
Show Me What You Got | Kingdom Come | 2006 | 62 | 65 | 85 | l,b | S
Lost One | Kingdom Come | 2006 | 40 | 82 | 50 | s,d,f | S | Chrisette Michele
Beach Chair | Kingdom Come | 2006 | 30 | 75 | 45 | o,f | C | Chris Martin
Roc Boys (And the Winner Is)... | American Gangster | 2007 | 72 | 88 | 80 | l,b | S
What We Talkin' About | The Blueprint 3 | 2009 | 40 | 75 | 62 | i,f | O | Luke Steele
D.O.A. (Death of Auto-Tune) | The Blueprint 3 | 2009 | 65 | 82 | 88 | b | S
Run This Town | The Blueprint 3 | 2009 | 85 | 78 | 82 | l,b,f | S | Rihanna, Kanye West
Empire State of Mind | The Blueprint 3 | 2009 | 98 | 85 | 75 | l,f | S | Alicia Keys
On to the Next One | The Blueprint 3 | 2009 | 68 | 72 | 90 | b,f | S | Swizz Beatz
Young Forever | The Blueprint 3 | 2009 | 62 | 75 | 50 | o,s,f | S,C | Mr Hudson
Holy Grail | Magna Carta Holy Grail | 2013 | 75 | 75 | 62 | i,l,f | O,S | Justin Timberlake
Part II (On the Run) | Magna Carta Holy Grail | 2013 | 55 | 68 | 50 | s,f | S | Beyoncé
Kill Jay Z | 4:44 | 2017 | 40 | 88 | 60 | i,d | O
The Story of O.J. | 4:44 | 2017 | 70 | 92 | 65 | l,d | S
4:44 | 4:44 | 2017 | 55 | 92 | 50 | s,d |
Family Feud | 4:44 | 2017 | 50 | 85 | 70 | f | S | Beyoncé
Smile | 4:44 | 2017 | 42 | 88 | 55 | s,d,f | | Gloria Carter
Legacy | 4:44 | 2017 | 35 | 85 | 45 | o,d | C
# Round 7: more songs, written from memory (not checked against a store catalog).
Crazy in Love | Dangerously in Love (Beyoncé) | 2003 | 96 | 92 | 85 | l,b,f | S | Beyoncé
Umbrella | Good Girl Gone Bad (Rihanna) | 2007 | 94 | 85 | 60 | l,f,i | O,S | Rihanna
Ni**as in Paris | Watch the Throne | 2011 | 94 | 88 | 92 | l,b,f | S | Kanye West
Drunk in Love | Beyoncé (Beyoncé) | 2013 | 88 | 88 | 55 | s,f,l | S | Beyoncé
Numb/Encore | Collision Course | 2004 | 84 | 72 | 80 | b,f,l | S | Linkin Park
Monster | My Beautiful Dark Twisted Fantasy (Kanye West) | 2010 | 84 | 92 | 85 | b,f | S | Kanye West, Rick Ross, Nicki Minaj, Bon Iver
Otis | Watch the Throne | 2011 | 82 | 84 | 80 | b,f,l | S | Kanye West, Otis Redding
Apeshit | Everything Is Love | 2018 | 80 | 82 | 80 | b,f,l | S | Beyoncé
No Church in the Wild | Watch the Throne | 2011 | 78 | 88 | 70 | i,f | O,S | Kanye West, Frank Ocean, The-Dream
Swagga Like Us | Paper Trail (T.I.) | 2008 | 78 | 75 | 78 | b,f | S | T.I., Kanye West, Lil Wayne
Déjà Vu | B'Day (Beyoncé) | 2006 | 78 | 75 | 85 | b,f | S | Beyoncé
Clique | Cruel Summer (GOOD Music) | 2012 | 76 | 75 | 78 | b,f | S,U | Kanye West, Big Sean
Diamonds from Sierra Leone (Remix) | Late Registration (Kanye West) | 2005 | 74 | 88 | 80 | f,b | S | Kanye West
Excuse Me Miss | The Blueprint 2: The Gift & the Curse | 2002 | 72 | 70 | 55 | l,s,f | S | Pharrell
Ain't No Ni**a | Reasonable Doubt | 1996 | 72 | 78 | 70 | l,f | S | Foxy Brown
Tom Ford | Magna Carta Holy Grail | 2013 | 72 | 72 | 82 | b,l | S
God Did | God Did (DJ Khaled) | 2022 | 72 | 85 | 65 | f,i | S | DJ Khaled, Rick Ross, Lil Wayne, John Legend, Fridayy
Money Ain't a Thang | Life in 1472 (Jermaine Dupri) | 1998 | 68 | 70 | 80 | b,f | S | Jermaine Dupri
Mr. Carter | Tha Carter III (Lil Wayne) | 2008 | 68 | 80 | 60 | f,d | S | Lil Wayne
Picasso Baby | Magna Carta Holy Grail | 2013 | 68 | 72 | 78 | b,l | S
Frontin' | Clones (The Neptunes) | 2003 | 66 | 70 | 50 | s,f | S,U | Pharrell
Lucifer | The Black Album | 2003 | 66 | 82 | 72 | d
Upgrade U | B'Day (Beyoncé) | 2006 | 66 | 68 | 72 | f,l | S | Beyoncé
Can I Live | Reasonable Doubt | 1996 | 62 | 88 | 50 | d,s
Moment of Clarity | The Black Album | 2003 | 62 | 88 | 55 | d,o
Hovi Baby | The Blueprint 2: The Gift & the Curse | 2002 | 60 | 68 | 85 | b | S
Blue Magic | American Gangster | 2007 | 60 | 70 | 70 | l,f | S | Pharrell
Where I'm From | In My Lifetime, Vol. 1 | 1997 | 58 | 82 | 60 | d
Money, Cash, Hoes | Vol. 2... Hard Knock Life | 1998 | 58 | 68 | 82 | b,f | S,U | DMX
Off That | The Blueprint 3 | 2009 | 58 | 62 | 85 | b,f |  | Drake
Success | American Gangster | 2007 | 56 | 80 | 65 | f,d |  | Nas
Do It Again (Put Ya Hands Up) | Vol. 3... Life and Times of S. Carter | 1999 | 56 | 68 | 82 | b,f | S | Beanie Sigel, Amil
Change the Game | The Dynasty: Roc La Familia | 2000 | 56 | 70 | 70 | f | S | Beanie Sigel, Memphis Bleek
Hola' Hovito | The Blueprint | 2001 | 56 | 75 | 80 | b,d
(Always Be My) Sunshine | In My Lifetime, Vol. 1 | 1997 | 55 | 50 | 60 | l,f | S | Babyface, Foxy Brown
Oceans | Magna Carta Holy Grail | 2013 | 55 | 80 | 40 | s,f,d |  | Frank Ocean
Threat | The Black Album | 2003 | 52 | 78 | 82 | d,b
Pray | American Gangster | 2007 | 52 | 82 | 50 | i,d
A Star Is Born | The Blueprint 3 | 2009 | 52 | 70 | 70 | f,d |  | J. Cole
Bam | 4:44 | 2017 | 52 | 72 | 72 | f,d |  | Damian Marley
Thank You | The Blueprint 3 | 2009 | 50 | 72 | 50 | i,d
Murder to Excellence | Watch the Throne | 2011 | 50 | 82 | 65 | d,o,f |  | Kanye West
Caught Their Eyes | 4:44 | 2017 | 45 | 80 | 45 | s,f,d |  | Frank Ocean
Fallin' | American Gangster | 2007 | 42 | 75 | 45 | o,s,d,f | U | Bilal
Nickels and Dimes | Magna Carta Holy Grail | 2013 | 38 | 72 | 40 | o,d | C,U
`);

const THE_WEEKND = parseRows('the-weeknd', 'The Weeknd', `
High for This | Trilogy | 2012 | 55 | 88 | 50 | i,s,d | O
Wicked Games | Trilogy | 2012 | 78 | 90 | 52 | l,s | S
The Morning | Trilogy | 2012 | 62 | 90 | 58 | s,d |
House of Balloons / Glass Table Girls | Trilogy | 2012 | 52 | 92 | 80 | b,d |
Professional | Kiss Land | 2013 | 38 | 85 | 55 | i,d | O
Belong to the World | Kiss Land | 2013 | 45 | 80 | 60 | l,d | S
Live For | Kiss Land | 2013 | 55 | 72 | 70 | f | S | Drake
Wanderlust | Kiss Land | 2013 | 42 | 82 | 80 | b,d |
Tears in the Rain | Kiss Land | 2013 | 32 | 82 | 40 | o,s,d | C
Real Life | Beauty Behind the Madness | 2015 | 48 | 82 | 65 | i | O
Losers | Beauty Behind the Madness | 2015 | 48 | 80 | 72 | f,d | | Labrinth
Tell Your Friends | Beauty Behind the Madness | 2015 | 62 | 85 | 60 | s,d |
Often | Beauty Behind the Madness | 2015 | 72 | 78 | 55 | l,s | S
The Hills | Beauty Behind the Madness | 2015 | 93 | 88 | 78 | l,b | S
Acquainted | Beauty Behind the Madness | 2015 | 62 | 82 | 50 | s |
Can't Feel My Face | Beauty Behind the Madness | 2015 | 93 | 85 | 90 | l,b | S
Earned It | Beauty Behind the Madness | 2015 | 85 | 80 | 38 | l,s | S
In the Night | Beauty Behind the Madness | 2015 | 72 | 80 | 82 | b | S
Prisoner | Beauty Behind the Madness | 2015 | 50 | 82 | 45 | s,f,d | | Lana Del Rey
Angel | Beauty Behind the Madness | 2015 | 45 | 85 | 50 | o,s,d | C
Starboy | Starboy | 2016 | 96 | 85 | 80 | i,l,b,f | O,S | Daft Punk
Party Monster | Starboy | 2016 | 72 | 78 | 62 | l,s | S
False Alarm | Starboy | 2016 | 62 | 72 | 95 | b | S
Reminder | Starboy | 2016 | 68 | 78 | 75 | l | S
Secrets | Starboy | 2016 | 58 | 80 | 82 | b,d |
Sidewalks | Starboy | 2016 | 50 | 85 | 62 | f,d | | Kendrick Lamar
Die for You | Starboy | 2016 | 88 | 82 | 55 | s |
I Feel It Coming | Starboy | 2016 | 85 | 85 | 68 | l,o,f | S,C | Daft Punk
Call Out My Name | My Dear Melancholy | 2018 | 82 | 85 | 45 | i,l,s | O,S
Privilege | My Dear Melancholy | 2018 | 40 | 85 | 40 | o,s,d | C
Alone Again | After Hours | 2020 | 50 | 88 | 62 | i,d | O
Snowchild | After Hours | 2020 | 55 | 88 | 50 | s,d |
Escape from LA | After Hours | 2020 | 52 | 85 | 58 | s,d |
Heartless | After Hours | 2020 | 80 | 80 | 85 | l,b | S
Faith | After Hours | 2020 | 50 | 88 | 80 | b,d |
Blinding Lights | After Hours | 2020 | 99 | 90 | 92 | l,b | S
In Your Eyes | After Hours | 2020 | 80 | 82 | 82 | l,b | S
Save Your Tears | After Hours | 2020 | 94 | 88 | 78 | l | S
After Hours | After Hours | 2020 | 62 | 92 | 68 | d,o |
Until I Bleed Out | After Hours | 2020 | 40 | 85 | 40 | o,s | C
Dawn FM | Dawn FM | 2022 | 40 | 82 | 50 | i | O
Take My Breath | Dawn FM | 2022 | 70 | 82 | 90 | l,b | S
Sacrifice | Dawn FM | 2022 | 72 | 85 | 90 | b | S
Out of Time | Dawn FM | 2022 | 80 | 90 | 55 | l,s | S
Here We Go... Again | Dawn FM | 2022 | 45 | 80 | 50 | s,f | | Tyler, the Creator
Less Than Zero | Dawn FM | 2022 | 65 | 88 | 72 | o |
Phantom Regret by Jim | Dawn FM | 2022 | 30 | 80 | 30 | o | C
Wake Me Up | Hurry Up Tomorrow | 2025 | 45 | 80 | 68 | i,f | O | Justice
Dancing in the Flames | Hurry Up Tomorrow | 2025 | 62 | 78 | 85 | l,b | S
Timeless | Hurry Up Tomorrow | 2025 | 75 | 72 | 82 | b,f | S | Playboi Carti
# Round 7: more songs, written from memory (not checked against a store catalog).
Creepin' | Heroes & Villains (Metro Boomin) | 2022 | 86 | 75 | 55 | f,s | S | Metro Boomin, 21 Savage
Love Me Harder | My Everything (Ariana Grande) | 2014 | 84 | 72 | 65 | f,l | S | Ariana Grande
One of the Girls | The Idol Episode 4 (Music from the HBO Original Series) | 2023 | 84 | 65 | 50 | s,f | S,U | Jennie, Lily-Rose Depp
Pray for Me | Black Panther: The Album | 2018 | 80 | 72 | 72 | f,l | S | Kendrick Lamar
Low Life | EVOL (Future) | 2016 | 80 | 72 | 55 | f,s | S | Future
Crew Love | Take Care (Drake) | 2011 | 78 | 85 | 45 | f,s |  | Drake
Hurricane | Donda (Kanye West) | 2021 | 76 | 80 | 60 | f,l | S | Kanye West, Lil Baby
Popular | The Idol Episode 4 (Music from the HBO Original Series) | 2023 | 72 | 55 | 70 | f,l | S,U | Madonna, Playboi Carti
Moth to a Flame | Paradise Again (Swedish House Mafia) | 2022 | 72 | 72 | 60 | f,s | S | Swedish House Mafia
Lost in the Fire | Hyperion (Gesaffelstein) | 2019 | 66 | 68 | 55 | f,s | S | Gesaffelstein
Is There Someone Else? | Dawn FM | 2022 | 66 | 82 | 45 | s,d
Smile | Fighting Demons (Juice WRLD) | 2021 | 62 | 62 | 50 | f,s | S | Juice WRLD
Lust for Life | Lust for Life (Lana Del Rey) | 2017 | 62 | 75 | 35 | f,s | S | Lana Del Rey
São Paulo | Hurry Up Tomorrow | 2025 | 62 | 60 | 85 | b,f | S | Anitta
Might Not | Up for Days (Belly) | 2015 | 60 | 60 | 55 | f,d | S,U | Belly
Wasted Times | My Dear Melancholy | 2018 | 60 | 75 | 40 | s,d
Cry for Me | Hurry Up Tomorrow | 2025 | 60 | 72 | 65 | l | S,U
Six Feet Under | Starboy | 2016 | 58 | 65 | 60 | f,d |  | Future
Gasoline | Dawn FM | 2022 | 58 | 80 | 80 | i,b,d
Twenty Eight | Trilogy | 2012 | 58 | 78 | 40 | s,d
Rockin' | Starboy | 2016 | 55 | 62 | 80 | b
Hardest to Love | After Hours | 2020 | 55 | 75 | 70 | d
Scared to Live | After Hours | 2020 | 55 | 78 | 25 | s,d,o
Shameless | Beauty Behind the Madness | 2015 | 55 | 72 | 30 | s,d
What You Need | Trilogy | 2012 | 55 | 80 | 40 | s,d
The Zone | Trilogy | 2012 | 55 | 78 | 35 | s,f,d |  | Drake
Try Me | My Dear Melancholy | 2018 | 52 | 70 | 35 | s,d
Loft Music | Trilogy | 2012 | 52 | 80 | 40 | s,d
Rolling Stone | Trilogy | 2012 | 52 | 78 | 25 | s,d
True Colors | Starboy | 2016 | 50 | 68 | 35 | s,d
Dark Times | Beauty Behind the Madness | 2015 | 50 | 65 | 35 | s,f,d |  | Ed Sheeran
How Do I Make You Love Me? | Dawn FM | 2022 | 50 | 78 | 80 | b,d
Reflections Laughing | Hurry Up Tomorrow | 2025 | 50 | 72 | 45 | f,d,s | U | Travis Scott, Florence + the Machine
Coming Down | Trilogy | 2012 | 50 | 78 | 35 | s,d
Kiss Land | Kiss Land | 2013 | 50 | 75 | 55 | i,d
Love to Lay | Starboy | 2016 | 48 | 62 | 70 | d
All I Know | Starboy | 2016 | 48 | 62 | 50 | f,d,s |  | Future
Too Late | After Hours | 2020 | 48 | 70 | 75 | d
I Heard You're Married | Dawn FM | 2022 | 48 | 70 | 70 | f,d |  | Lil Wayne
Open Hearts | Hurry Up Tomorrow | 2025 | 48 | 70 | 60 | d | U
The Knowing | Trilogy | 2012 | 48 | 82 | 30 | o,d
Attention | Starboy | 2016 | 45 | 60 | 55 | d,s
Best Friends | Dawn FM | 2022 | 45 | 72 | 60 | d
Hurry Up Tomorrow | Hurry Up Tomorrow | 2025 | 45 | 75 | 25 | o,s | C,U
Adaptation | Kiss Land | 2013 | 42 | 70 | 35 | s,d
`);

const SZA = parseRows('sza', 'SZA', `
Babylon | Z | 2014 | 45 | 85 | 55 | s,d,f | S | Kendrick Lamar
Child's Play | Z | 2014 | 38 | 85 | 60 | d,f | | Chance the Rapper
Warm Winds | Z | 2014 | 30 | 82 | 50 | s,f,d | | Isaiah Rashad
Supermodel | Ctrl | 2017 | 60 | 92 | 45 | i,s,d | O
Love Galore | Ctrl | 2017 | 82 | 88 | 65 | l,f | S | Travis Scott
Doves in the Wind | Ctrl | 2017 | 55 | 88 | 62 | d,f | | Kendrick Lamar
Drew Barrymore | Ctrl | 2017 | 70 | 92 | 55 | l,s | S
Prom | Ctrl | 2017 | 60 | 85 | 80 | b,d |
The Weekend | Ctrl | 2017 | 88 | 90 | 55 | l,s | S
Go Gina | Ctrl | 2017 | 50 | 85 | 72 | d |
Garden (Say It Like Dat) | Ctrl | 2017 | 68 | 88 | 50 | s | S
Broken Clocks | Ctrl | 2017 | 78 | 90 | 62 | l | S
Anything | Ctrl | 2017 | 45 | 82 | 68 | d |
Wavy (Interlude) | Ctrl | 2017 | 35 | 75 | 50 | s,f | | James Fauntleroy
Normal Girl | Ctrl | 2017 | 55 | 85 | 58 | s,d |
Pretty Little Birds | Ctrl | 2017 | 48 | 88 | 40 | s,f,d | | Isaiah Rashad
20 Something | Ctrl | 2017 | 58 | 92 | 35 | o,s,d | C
SOS | SOS | 2022 | 55 | 85 | 80 | i,b | O
Kill Bill | SOS | 2022 | 99 | 90 | 62 | l | S
Seek & Destroy | SOS | 2022 | 60 | 85 | 72 | d |
Low | SOS | 2022 | 78 | 80 | 85 | b |
Love Language | SOS | 2022 | 58 | 82 | 50 | s |
Blind | SOS | 2022 | 72 | 88 | 40 | s |
Used | SOS | 2022 | 50 | 78 | 60 | f,d | | Don Toliver
Snooze | SOS | 2022 | 93 | 90 | 52 | l,s | S
Notice Me | SOS | 2022 | 55 | 85 | 70 | d |
Gone Girl | SOS | 2022 | 50 | 85 | 45 | s,d |
Smoking on My Ex Pack | SOS | 2022 | 50 | 80 | 80 | b |
Ghost in the Machine | SOS | 2022 | 55 | 88 | 50 | s,f,d | | Phoebe Bridgers
F2F | SOS | 2022 | 55 | 78 | 88 | b |
Nobody Gets Me | SOS | 2022 | 75 | 85 | 40 | s,l | S
Conceited | SOS | 2022 | 45 | 78 | 78 | b |
Special | SOS | 2022 | 50 | 88 | 35 | s,d,o |
Far | SOS | 2022 | 40 | 82 | 55 | d,o |
Shirt | SOS | 2022 | 80 | 85 | 78 | l,b | S
Open Arms | SOS | 2022 | 55 | 80 | 45 | s,f | | Travis Scott
I Hate U | SOS | 2022 | 80 | 82 | 50 | l,s | S
Good Days | SOS | 2022 | 88 | 92 | 48 | l,s,o | S
Forgiveless | SOS | 2022 | 35 | 78 | 75 | o,f | C | Ol' Dirty Bastard
Saturn | SOS Deluxe: Lana | 2024 | 85 | 88 | 60 | l,i,o | S
30 for 30 | SOS Deluxe: Lana | 2024 | 70 | 82 | 55 | f,s,o | | Kendrick Lamar
Drive | SOS Deluxe: Lana | 2024 | 45 | 80 | 55 | o,d |
BMF | SOS Deluxe: Lana | 2024 | 62 | 78 | 80 | b |
Diamond Boy (DTM) | SOS Deluxe: Lana | 2024 | 42 | 78 | 58 | i,d |
Crybaby | SOS Deluxe: Lana | 2024 | 45 | 78 | 50 | s,o |
Kitchen | SOS Deluxe: Lana | 2024 | 48 | 80 | 45 | s,d |
# Round 7: more songs, written from memory (not checked against a store catalog).
All the Stars | Black Panther: The Album | 2018 | 92 | 85 | 65 | f,l | S | Kendrick Lamar
Luther | GNX (Kendrick Lamar) | 2024 | 92 | 82 | 45 | f,s,l | S | Kendrick Lamar
Kiss Me More | Planet Her (Doja Cat) | 2021 | 90 | 78 | 65 | f,l | S | Doja Cat
What Lovers Do | Red Pill Blues (Maroon 5) | 2017 | 76 | 58 | 65 | f,l | S | Maroon 5
Slime You Out | For All the Dogs (Drake) | 2023 | 76 | 55 | 40 | f,s | S | Drake
Rich Baby Daddy | For All the Dogs (Drake) | 2023 | 72 | 60 | 80 | f,b | S | Drake, Sexyy Red
Hit Different | Non-album single | 2020 | 66 | 72 | 55 | l,s,f | S,U | Ty Dolla $ign
Consideration | Anti (Rihanna) | 2016 | 62 | 80 | 55 | f,i | O | Rihanna
Gloria | GNX (Kendrick Lamar) | 2024 | 62 | 75 | 45 | f,s,o | C,U | Kendrick Lamar
Big Boys | SOS Deluxe: Lana | 2024 | 58 | 70 | 50 | s,d
Telekinesis | Utopia (Travis Scott) | 2023 | 55 | 72 | 45 | f,d |  | Travis Scott, Future
I Do | Invasion of Privacy (Cardi B) | 2018 | 55 | 68 | 70 | f,d | U | Cardi B
Too Late | SOS | 2022 | 52 | 72 | 76 | d,b
2AM | Ctrl (Deluxe) | 2022 | 50 | 72 | 45 | s,d
The Other Side | Trolls World Tour (Original Motion Picture Soundtrack) | 2020 | 48 | 55 | 60 | f,d | S | Justin Timberlake
What Do I Do | SOS Deluxe: Lana | 2024 | 48 | 72 | 50 | d
Love Me 4 Me | SOS Deluxe: Lana | 2024 | 45 | 70 | 45 | s,d
Scorsese Baby Daddy | SOS Deluxe: Lana | 2024 | 45 | 65 | 55 | d | U
Joni | SOS Deluxe: Lana | 2024 | 45 | 72 | 35 | s,d
Percolator | Ctrl (Deluxe) | 2022 | 45 | 70 | 65 | d
Chill Baby | SOS Deluxe: Lana | 2024 | 42 | 68 | 40 | s,d | U
Psycho | SOS Deluxe: Lana | 2024 | 40 | 66 | 55 | d | U
No More Hiding | SOS Deluxe: Lana | 2024 | 40 | 70 | 25 | i,s,d | O,U
My Turn | SOS Deluxe: Lana | 2024 | 40 | 66 | 55 | d | U
Miles | Ctrl (Deluxe) | 2022 | 40 | 68 | 45 | d | U
Julia | Z | 2014 | 40 | 70 | 40 | d,s
Ronnie Drake | Cilvia Demo (Isaiah Rashad) | 2014 | 38 | 72 | 40 | f,d,s | U | Isaiah Rashad
Jodie | Ctrl (Deluxe) | 2022 | 38 | 66 | 40 | d,s | U
Sweet November | Z | 2014 | 38 | 68 | 30 | s,d
Get Behind Me (Interlude) | SOS Deluxe: Lana | 2024 | 35 | 64 | 30 | d,s | U
Awkward | Ctrl (Deluxe) | 2022 | 35 | 64 | 40 | d,s | U
Tread Carefully | Ctrl (Deluxe) | 2022 | 35 | 64 | 35 | d,s,o | U
Ice.Moon | S | 2013 | 34 | 68 | 35 | i,d | U
Twenty Fourteen | Z | 2014 | 34 | 70 | 30 | i,d | U,X
Hiiijack | Z | 2014 | 32 | 64 | 40 | d | U
Green Mile | Z | 2014 | 32 | 66 | 30 | d | U
Sobriety | Sobriety | 2014 | 32 | 66 | 35 | d | U
Omega | Z | 2014 | 30 | 65 | 25 | d,o | U
Shattered Ring | Z | 2014 | 30 | 65 | 30 | s,d | U
`);

const BEYONCE = parseRows('beyonce', 'Beyoncé', `
Crazy in Love | Dangerously in Love | 2003 | 98 | 92 | 92 | i,l,b,f | O,S | Jay-Z
Baby Boy | Dangerously in Love | 2003 | 85 | 78 | 80 | l,f | S | Sean Paul
Dangerously in Love 2 | Dangerously in Love | 2003 | 60 | 85 | 32 | s,d,o |
Déjà Vu | B'Day | 2006 | 80 | 82 | 92 | i,b,f | O,S | Jay-Z
Get Me Bodied | B'Day | 2006 | 70 | 80 | 90 | b | S
Ring the Alarm | B'Day | 2006 | 65 | 80 | 94 | b | S
Freakum Dress | B'Day | 2006 | 50 | 85 | 82 | b,d |
Irreplaceable | B'Day | 2006 | 93 | 85 | 58 | l,s | S
If I Were a Boy | I Am... Sasha Fierce | 2008 | 84 | 80 | 50 | i,l,s | O,S
Halo | I Am... Sasha Fierce | 2008 | 96 | 88 | 62 | l,s,o | S
Single Ladies (Put a Ring on It) | I Am... Sasha Fierce | 2008 | 97 | 92 | 90 | l,b | S
Sweet Dreams | I Am... Sasha Fierce | 2008 | 78 | 78 | 80 | l,b | S
1+1 | 4 | 2011 | 62 | 88 | 35 | i,s | O
Best Thing I Never Had | 4 | 2011 | 80 | 82 | 58 | l,s | S
Party | 4 | 2011 | 60 | 85 | 60 | s,f,d | S | André 3000
Love On Top | 4 | 2011 | 88 | 90 | 75 | l | S
Countdown | 4 | 2011 | 72 | 88 | 90 | b | S
Run the World (Girls) | 4 | 2011 | 85 | 75 | 95 | l,b,o | S,C
Pretty Hurts | Beyoncé | 2013 | 70 | 88 | 45 | i,s | O,S
Haunted | Beyoncé | 2013 | 40 | 90 | 62 | d |
Drunk in Love | Beyoncé | 2013 | 92 | 90 | 60 | l,s,f | S | Jay-Z
Partition | Beyoncé | 2013 | 82 | 88 | 78 | l,b | S
Flawless | Beyoncé | 2013 | 75 | 90 | 85 | b,f | | Chimamanda Ngozi Adichie
Superpower | Beyoncé | 2013 | 40 | 85 | 40 | s,f,d | | Frank Ocean
Rocket | Beyoncé | 2013 | 45 | 88 | 35 | s,d |
Blue | Beyoncé | 2013 | 45 | 82 | 42 | o,f | C | Blue Ivy
Pray You Catch Me | Lemonade | 2016 | 50 | 88 | 35 | i,d | O
Hold Up | Lemonade | 2016 | 78 | 90 | 72 | l | S
Don't Hurt Yourself | Lemonade | 2016 | 55 | 90 | 88 | b,f,d | | Jack White
Sorry | Lemonade | 2016 | 80 | 90 | 80 | l,b | S
6 Inch | Lemonade | 2016 | 58 | 85 | 60 | f,d | | The Weeknd
Daddy Lessons | Lemonade | 2016 | 50 | 85 | 70 | d | S
Sandcastles | Lemonade | 2016 | 45 | 90 | 30 | s,d |
Freedom | Lemonade | 2016 | 70 | 95 | 85 | b,f | S | Kendrick Lamar
All Night | Lemonade | 2016 | 55 | 88 | 50 | s,o | S
Formation | Lemonade | 2016 | 90 | 95 | 80 | l,b,o | S,C
I'm That Girl | Renaissance | 2022 | 45 | 88 | 70 | i,d | O
Cuff It | Renaissance | 2022 | 88 | 88 | 82 | l,b | S
Energy | Renaissance | 2022 | 50 | 82 | 85 | f,b | | Beam
Break My Soul | Renaissance | 2022 | 88 | 85 | 88 | l,b | S
Church Girl | Renaissance | 2022 | 60 | 85 | 88 | b,d |
Virgo's Groove | Renaissance | 2022 | 58 | 92 | 72 | d |
Summer Renaissance | Renaissance | 2022 | 50 | 88 | 82 | o | C
Ameriican Requiem | Cowboy Carter | 2024 | 45 | 88 | 55 | i,d | O
Blackbiird | Cowboy Carter | 2024 | 40 | 82 | 35 | s,f | | Tanner Adell, Brittney Spencer, Tiera Kennedy, Reyna Roberts
16 Carriages | Cowboy Carter | 2024 | 70 | 88 | 55 | l,s | S
Texas Hold 'Em | Cowboy Carter | 2024 | 92 | 80 | 80 | l,b | S
II Most Wanted | Cowboy Carter | 2024 | 65 | 80 | 50 | s,f | | Miley Cyrus
Ya Ya | Cowboy Carter | 2024 | 55 | 88 | 90 | b,d |
Amen | Cowboy Carter | 2024 | 35 | 85 | 35 | o,s | C
# Round 7: more songs, written from memory (not checked against a store catalog).
Say My Name | The Writing's on the Wall (Destiny's Child) | 1999 | 90 | 90 | 60 | l,s | S | Destiny's Child
Bills, Bills, Bills | The Writing's on the Wall (Destiny's Child) | 1999 | 80 | 78 | 62 | l,s | S | Destiny's Child
Jumpin', Jumpin' | The Writing's on the Wall (Destiny's Child) | 1999 | 72 | 72 | 78 | b,l | S | Destiny's Child
Independent Women Part I | Survivor (Destiny's Child) | 2000 | 84 | 76 | 80 | l,b | O,S,U | Destiny's Child
Survivor | Survivor (Destiny's Child) | 2001 | 85 | 80 | 80 | l,b | S | Destiny's Child
Bootylicious | Survivor (Destiny's Child) | 2001 | 82 | 76 | 80 | b,l | S | Destiny's Child
Lose My Breath | Destiny Fulfilled (Destiny's Child) | 2004 | 78 | 76 | 88 | b,l,i | O,S | Destiny's Child
Soldier | Destiny Fulfilled (Destiny's Child) | 2004 | 74 | 70 | 66 | f,l | S | Destiny's Child, T.I., Lil Wayne
Cater 2 U | Destiny Fulfilled (Destiny's Child) | 2005 | 66 | 70 | 35 | s | S | Destiny's Child
'03 Bonnie & Clyde | The Blueprint 2: The Gift & The Curse (Jay-Z) | 2002 | 82 | 80 | 62 | f,l | S | Jay-Z
Telephone | The Fame Monster (Lady Gaga) | 2009 | 90 | 82 | 92 | b,f,l | S | Lady Gaga
Feeling Myself | The Pinkprint (Nicki Minaj) | 2014 | 72 | 76 | 74 | f | S | Nicki Minaj
Savage Remix | Suga (Megan Thee Stallion) | 2020 | 82 | 78 | 82 | f,b,l | S | Megan Thee Stallion
Part II (On the Run) | Magna Carta Holy Grail (Jay-Z) | 2013 | 60 | 66 | 40 | f,s | S | Jay-Z
Naughty Girl | Dangerously in Love | 2003 | 82 | 78 | 60 | l,s | S
Me, Myself and I | Dangerously in Love | 2003 | 72 | 76 | 35 | s | S
Upgrade U | B'Day | 2006 | 68 | 74 | 76 | f,l | S | Jay-Z
Green Light | B'Day | 2006 | 55 | 70 | 80 | b,d | S
Listen | Dreamgirls (Music from the Motion Picture) | 2006 | 78 | 82 | 30 | s,o | S
Check on It | B'Day | 2005 | 78 | 64 | 78 | b,f,l | S,U | Slim Thug
Beautiful Liar | B'Day | 2007 | 80 | 72 | 70 | f,l | S | Shakira
Diva | I Am... Sasha Fierce | 2008 | 72 | 68 | 90 | b | S
Ego | I Am... Sasha Fierce | 2008 | 68 | 72 | 55 | s | S
Video Phone | I Am... Sasha Fierce | 2008 | 60 | 62 | 78 | b | S
Broken-Hearted Girl | I Am... Sasha Fierce | 2008 | 58 | 72 | 30 | s | S
I Care | 4 | 2011 | 52 | 80 | 45 | s,d
End of Time | 4 | 2011 | 58 | 78 | 85 | b,o,d
I Was Here | 4 | 2011 | 58 | 78 | 25 | o,s
XO | Beyoncé | 2013 | 76 | 84 | 60 | l,s | S
7/11 | Beyoncé (Platinum Edition) | 2014 | 72 | 72 | 92 | b | S
Mine | Beyoncé | 2013 | 58 | 80 | 35 | s,f,d |  | Drake
Love Drought | Lemonade | 2016 | 55 | 82 | 35 | s,d
Apeshit | Everything Is Love (The Carters) | 2018 | 78 | 80 | 80 | b,f,l | S | Jay-Z
Spirit | The Lion King: The Gift | 2019 | 66 | 76 | 40 | s,o | S,U
Brown Skin Girl | The Lion King: The Gift | 2019 | 74 | 84 | 45 | s,f | S | Blue Ivy Carter, Saint Jhn, Wizkid
Black Parade | The Lion King: The Gift (Deluxe) | 2020 | 70 | 84 | 70 | l | S,U
Before I Let Go | Homecoming: The Live Album | 2019 | 74 | 78 | 80 | b,o | C,S,U
Alien Superstar | Renaissance | 2022 | 76 | 88 | 78 | b
Cozy | Renaissance | 2022 | 60 | 84 | 78 | b,d
Plastic Off the Sofa | Renaissance | 2022 | 58 | 86 | 30 | s,d
Heated | Renaissance | 2022 | 62 | 84 | 85 | b,d
America Has a Problem | Renaissance | 2022 | 64 | 80 | 82 | b | S
Jolene | Cowboy Carter | 2024 | 68 | 62 | 50 | s
Levii's Jeans | Cowboy Carter | 2024 | 66 | 70 | 50 | f,s |  | Post Malone
`);

const TAYLOR_SWIFT = parseRows('taylor-swift', 'Taylor Swift', `
Tim McGraw | Taylor Swift | 2006 | 70 | 78 | 55 | i,l,s | O,S
Teardrops on My Guitar | Taylor Swift | 2006 | 80 | 80 | 50 | l,s | S
Our Song | Taylor Swift | 2006 | 75 | 80 | 72 | l,o | S,C
Fearless | Fearless | 2008 | 65 | 82 | 70 | i | O,S
Love Story | Fearless | 2008 | 96 | 88 | 78 | l,b | S
You Belong with Me | Fearless | 2008 | 94 | 85 | 82 | l,b | S
Mine | Speak Now | 2010 | 75 | 82 | 72 | i,l | O,S
Dear John | Speak Now | 2010 | 50 | 92 | 40 | s,d |
Enchanted | Speak Now | 2010 | 72 | 92 | 50 | s |
Long Live | Speak Now | 2010 | 55 | 92 | 68 | o,d | C
State of Grace | Red | 2012 | 50 | 90 | 80 | i,d | O
I Knew You Were Trouble | Red | 2012 | 90 | 82 | 88 | l,b | S
All Too Well | Red | 2012 | 82 | 99 | 50 | s,o |
22 | Red | 2012 | 85 | 78 | 88 | l,b | S
We Are Never Ever Getting Back Together | Red | 2012 | 92 | 78 | 85 | l,b | S
Everything Has Changed | Red | 2012 | 65 | 75 | 55 | s,f | S | Ed Sheeran
Begin Again | Red | 2012 | 55 | 85 | 52 | o | S,C
Blank Space | 1989 | 2014 | 96 | 92 | 78 | l,b | S
Style | 1989 | 2014 | 90 | 92 | 80 | l,b | S
Shake It Off | 1989 | 2014 | 98 | 82 | 92 | l,b | S
Wildest Dreams | 1989 | 2014 | 88 | 85 | 50 | l,s | S
Clean | 1989 | 2014 | 50 | 92 | 45 | o,s,d | C
...Ready for It? | reputation | 2017 | 82 | 85 | 92 | i,b | O,S
End Game | reputation | 2017 | 70 | 70 | 78 | f,b | S | Ed Sheeran, Future
Delicate | reputation | 2017 | 82 | 90 | 60 | l,s | S
Look What You Made Me Do | reputation | 2017 | 90 | 75 | 82 | l,b | S
Getaway Car | reputation | 2017 | 60 | 92 | 84 | b,d |
New Year's Day | reputation | 2017 | 45 | 90 | 30 | o,s,d | C
Cruel Summer | Lover | 2019 | 95 | 95 | 86 | l,b | S
Lover | Lover | 2019 | 85 | 90 | 48 | l,s | S
Me! | Lover | 2019 | 75 | 55 | 85 | b,f | S | Brendon Urie
Daylight | Lover | 2019 | 50 | 92 | 50 | o,d | C
the 1 | folklore | 2020 | 45 | 88 | 55 | i,d | O
cardigan | folklore | 2020 | 85 | 92 | 50 | l,s | S
exile | folklore | 2020 | 78 | 92 | 45 | s,f | S | Bon Iver
my tears ricochet | folklore | 2020 | 50 | 95 | 45 | s,d |
willow | evermore | 2020 | 72 | 85 | 55 | i,l | O,S
champagne problems | evermore | 2020 | 70 | 95 | 40 | s |
no body, no crime | evermore | 2020 | 55 | 82 | 70 | f,d | S | HAIM
evermore | evermore | 2020 | 35 | 88 | 40 | o,f | C | Bon Iver
Lavender Haze | Midnights | 2022 | 80 | 85 | 72 | i,l | O,S
Anti-Hero | Midnights | 2022 | 97 | 88 | 72 | l | S
You're on Your Own, Kid | Midnights | 2022 | 55 | 95 | 62 | d |
Karma | Midnights | 2022 | 82 | 75 | 82 | l,b | S
Mastermind | Midnights | 2022 | 50 | 82 | 70 | o | C
Fortnight | The Tortured Poets Department | 2024 | 85 | 80 | 50 | i,l,f | O,S | Post Malone
Florida!!! | The Tortured Poets Department | 2024 | 55 | 82 | 82 | b,f | | Florence + the Machine
loml | The Tortured Poets Department | 2024 | 40 | 88 | 25 | s,d |
The Fate of Ophelia | The Life of a Showgirl | 2025 | 88 | 78 | 70 | i,l | O,S
The Life of a Showgirl | The Life of a Showgirl | 2025 | 50 | 70 | 68 | o,f | C | Sabrina Carpenter
# Round 7: more songs, written from memory (not checked against a store catalog).
Picture to Burn | Taylor Swift | 2006 | 70 | 66 | 78 | b,l | S
Should've Said No | Taylor Swift | 2006 | 66 | 70 | 78 | b | S
White Horse | Fearless | 2008 | 70 | 78 | 25 | s | S
Fifteen | Fearless | 2008 | 74 | 76 | 40 | s,l | S
Back to December | Speak Now | 2010 | 76 | 80 | 35 | s,l | S
Mean | Speak Now | 2010 | 72 | 74 | 55 | l | S
Sparks Fly | Speak Now | 2010 | 68 | 76 | 78 | b | S
The Story of Us | Speak Now | 2010 | 64 | 72 | 78 | b | S
Red | Red | 2012 | 68 | 74 | 70 | l | S
Treacherous | Red | 2012 | 56 | 84 | 40 | s,d
Holy Ground | Red | 2012 | 55 | 80 | 80 | b,d
Safe & Sound | The Hunger Games: Songs from District 12 and Beyond | 2011 | 60 | 76 | 20 | s,f,o | S,U | The Civil Wars
Welcome to New York | 1989 | 2014 | 62 | 58 | 78 | i,b | O,S
Out of the Woods | 1989 | 2014 | 76 | 86 | 80 | b,l | S
Bad Blood | 1989 | 2014 | 84 | 64 | 82 | b,f,l | S | Kendrick Lamar
New Romantics | 1989 | 2014 | 66 | 82 | 80 | b | S
I Don't Wanna Live Forever | Fifty Shades Darker soundtrack (Zayn) | 2016 | 80 | 66 | 55 | f,s,l | S,U | Zayn
Gorgeous | reputation | 2017 | 66 | 66 | 65 | l | S
Call It What You Want | reputation | 2017 | 60 | 78 | 45 | s | S
Dress | reputation | 2017 | 58 | 82 | 50 | s,d
Don't Blame Me | reputation | 2017 | 64 | 76 | 80 | b,d
You Need to Calm Down | Lover | 2019 | 80 | 62 | 70 | l | S
The Man | Lover | 2019 | 76 | 70 | 72 | l | S
Death by a Thousand Cuts | Lover | 2019 | 58 | 82 | 70 | d
august | folklore | 2020 | 78 | 88 | 55 | s
betty | folklore | 2020 | 72 | 86 | 55 | s | S
invisible string | folklore | 2020 | 64 | 84 | 40 | s,d
mirrorball | folklore | 2020 | 62 | 84 | 35 | s,d
'tis the damn season | evermore | 2020 | 64 | 86 | 35 | s,d
tolerate it | evermore | 2020 | 56 | 86 | 25 | s,d
Bejeweled | Midnights | 2022 | 72 | 70 | 80 | b,l | S
Midnight Rain | Midnights | 2022 | 66 | 76 | 55 | s
Snow on the Beach | Midnights | 2022 | 64 | 68 | 30 | s,f |  | Lana Del Rey
Maroon | Midnights | 2022 | 62 | 82 | 50 | s,d
Is It Over Now? | 1989 (Taylor's Version) | 2023 | 80 | 82 | 78 | b,l | S
Mr. Perfectly Fine | Fearless (Taylor's Version) | 2021 | 64 | 78 | 78 | b,d
I Can Do It With a Broken Heart | The Tortured Poets Department | 2024 | 70 | 80 | 80 | b | S,U
Down Bad | The Tortured Poets Department | 2024 | 64 | 76 | 55 | s
So Long, London | The Tortured Poets Department | 2024 | 62 | 86 | 45 | s,d
Opalite | The Life of a Showgirl | 2025 | 70 | 70 | 70 | l | S,U
Elizabeth Taylor | The Life of a Showgirl | 2025 | 62 | 68 | 60 | s
Two Is Better Than One | Love Drunk (Boys Like Girls) | 2009 | 64 | 62 | 50 | f,s | S | Boys Like Girls
Highway Don't Care | Two Lanes of Freedom (Tim McGraw) | 2013 | 62 | 70 | 55 | f,s | S,U | Tim McGraw, Keith Urban
us. | The Secret of Us (Gracie Abrams) | 2024 | 64 | 74 | 40 | f,s | S | Gracie Abrams
`);

const MORGAN_WALLEN = parseRows('morgan-wallen', 'Morgan Wallen', `
The Way I Talk | If I Know Me | 2018 | 55 | 72 | 72 | i,d | O,S
Up Down | If I Know Me | 2018 | 75 | 65 | 90 | l,b,f | S | Florida Georgia Line
Whiskey Glasses | If I Know Me | 2018 | 92 | 78 | 80 | l,b | S
Chasin' You | If I Know Me | 2018 | 80 | 80 | 62 | l,s | S
If I Know Me | If I Know Me | 2018 | 45 | 78 | 55 | i,o,d |
Talkin' Tennessee | If I Know Me | 2018 | 40 | 80 | 50 | s,d,o |
Sand in My Boots | Dangerous: The Double Album | 2021 | 82 | 85 | 48 | i,s | O,S
Wasted on You | Dangerous: The Double Album | 2021 | 85 | 82 | 58 | l,s | S
7 Summers | Dangerous: The Double Album | 2021 | 85 | 85 | 52 | l,s,o | S
More Than My Hometown | Dangerous: The Double Album | 2021 | 88 | 82 | 78 | l,b | S
This Bar | Dangerous: The Double Album | 2021 | 65 | 80 | 60 | l,s |
Somebody's Problem | Dangerous: The Double Album | 2021 | 62 | 82 | 55 | s,d |
Cover Me Up | Dangerous: The Double Album | 2021 | 70 | 85 | 38 | s,o |
Dangerous | Dangerous: The Double Album | 2021 | 50 | 78 | 75 | i,d |
Warning | Dangerous: The Double Album | 2021 | 45 | 78 | 70 | d |
865 | Dangerous: The Double Album | 2021 | 45 | 80 | 55 | s,d |
Only Thing That's Gone | Dangerous: The Double Album | 2021 | 45 | 82 | 45 | s,f,d | | Chris Stapleton
Outlaw | Dangerous: The Double Album | 2021 | 40 | 72 | 82 | b,f | | Ben Burgess
Born with a Beer in My Hand | One Thing at a Time | 2023 | 50 | 80 | 80 | i,b | O
Last Night | One Thing at a Time | 2023 | 99 | 80 | 70 | l | S
You Proof | One Thing at a Time | 2023 | 92 | 78 | 82 | l,b | S
Thought You Should Know | One Thing at a Time | 2023 | 82 | 88 | 40 | l,s,o | S
One Thing at a Time | One Thing at a Time | 2023 | 70 | 75 | 82 | i,b |
Thinkin' Bout Me | One Thing at a Time | 2023 | 82 | 78 | 78 | l,b | S
Everything I Love | One Thing at a Time | 2023 | 80 | 78 | 84 | l,b | S
Man Made a Bar | One Thing at a Time | 2023 | 65 | 78 | 58 | f,s | S | Eric Church
Cowgirls | One Thing at a Time | 2023 | 66 | 75 | 72 | f,l | S | Ernest
'98 Braves | One Thing at a Time | 2023 | 55 | 85 | 62 | d |
Tennessee Fan | One Thing at a Time | 2023 | 50 | 75 | 86 | b,d |
Ain't That Some | One Thing at a Time | 2023 | 50 | 75 | 90 | b |
Devil Don't Know | One Thing at a Time | 2023 | 45 | 80 | 55 | s,d |
Sunrise | One Thing at a Time | 2023 | 50 | 80 | 60 | d,o |
Dying Man | One Thing at a Time | 2023 | 40 | 80 | 45 | s,o,d |
Last Drive Down Main | One Thing at a Time | 2023 | 45 | 78 | 65 | d |
Keith Whitley | One Thing at a Time | 2023 | 40 | 78 | 58 | d |
Whiskey Friends | One Thing at a Time | 2023 | 45 | 72 | 78 | b |
Lies Lies Lies | I'm the Problem | 2025 | 80 | 78 | 45 | l,s | S
Love Somebody | I'm the Problem | 2025 | 88 | 78 | 72 | l | S
I'm the Problem | I'm the Problem | 2025 | 80 | 78 | 78 | l,b | S
Just in Case | I'm the Problem | 2025 | 72 | 75 | 70 | l | S
What I Want | I'm the Problem | 2025 | 90 | 72 | 68 | l,f | S | Tate McRae
I Ain't Comin' Back | I'm the Problem | 2025 | 55 | 72 | 62 | f,s | | Post Malone
Smile | I'm the Problem | 2025 | 60 | 78 | 50 | s,o |
I Got Better | I'm the Problem | 2025 | 60 | 80 | 55 | s,o |
# Round 7: more songs, written from memory (not checked against a store catalog).
I Had Some Help | F-1 Trillion (Post Malone) | 2024 | 92 | 80 | 78 | f,b,l | S | Post Malone
Broadway Girls | 7220 (Lil Durk) | 2022 | 66 | 62 | 55 | f,s | S | Lil Durk
Heartless | Diplo Presents Thomas Wesley, Chapter 1: Snake Oil (Diplo) | 2019 | 62 | 58 | 70 | f,l | S,U | Diplo
Still Goin Down | Dangerous: The Double Album | 2021 | 60 | 66 | 78 | b
Neon Eyes | Dangerous: The Double Album | 2021 | 54 | 66 | 60 | d
Need a Boat | Dangerous: The Double Album | 2021 | 44 | 60 | 70 | d
Beer Don't | Dangerous: The Double Album | 2021 | 48 | 62 | 60 | d
Wonderin' Bout the Wind | Dangerous: The Double Album | 2021 | 50 | 68 | 40 | s,d
Rednecks, Red Letters, Red Dirt | Dangerous: The Double Album | 2021 | 46 | 64 | 55 | d | U
Your Bartender | Dangerous: The Double Album | 2021 | 52 | 66 | 45 | s,d
Blame It on Me | Dangerous: The Double Album | 2021 | 44 | 62 | 50 | d | U
Quittin' Time | Dangerous: The Double Album | 2021 | 48 | 66 | 45 | s,o | U
Bandaid on a Bullet Hole | Dangerous: The Double Album | 2021 | 56 | 70 | 40 | s
Silverado for Sale | Dangerous: The Double Album | 2021 | 52 | 70 | 35 | s,d
More Surprised Than Me | Dangerous: The Double Album | 2021 | 52 | 68 | 40 | s | U
Whiskey'd My Way | Dangerous: The Double Album | 2021 | 50 | 64 | 55 | d | U
Me on Whiskey | Dangerous: The Double Album | 2021 | 48 | 64 | 40 | s,d | U
Country A$$ Shit | Dangerous: The Double Album | 2021 | 50 | 60 | 85 | b
Hope That's True | One Thing at a Time | 2023 | 48 | 70 | 35 | s,o
Me to Me | One Thing at a Time | 2023 | 52 | 66 | 45 | s
Single Than She Was | One Thing at a Time | 2023 | 48 | 64 | 50 | d
Neon Star (Country Boy Lullaby) | One Thing at a Time | 2023 | 44 | 68 | 35 | s,d | U
I Wrote the Book | One Thing at a Time | 2023 | 54 | 66 | 65 | d
Tennessee Numbers | One Thing at a Time | 2023 | 46 | 64 | 78 | b,d
Good Girl Gone Missin' | One Thing at a Time | 2023 | 44 | 62 | 50 | d | U
Money on Me | One Thing at a Time | 2023 | 42 | 60 | 60 | d | U
In the Bible | One Thing at a Time | 2023 | 46 | 66 | 40 | s,d
Don't Think Jesus | One Thing at a Time | 2023 | 54 | 72 | 30 | s,o
F150-50 | One Thing at a Time | 2023 | 44 | 60 | 70 | d
180 (Lifestyle) | One Thing at a Time | 2023 | 44 | 62 | 78 | b,d
Days That End in Why | One Thing at a Time | 2023 | 48 | 66 | 55 | d | U
Me + All Your Reasons | One Thing at a Time | 2023 | 46 | 64 | 45 | s,d | U
I Deserve a Drink | One Thing at a Time | 2023 | 46 | 64 | 50 | d | U
Superman | I'm the Problem | 2025 | 52 | 68 | 40 | s
Kick Myself | I'm the Problem | 2025 | 50 | 64 | 55 | d | U
Falling Apart | I'm the Problem | 2025 | 52 | 66 | 45 | s | U
Miami | I'm the Problem | 2025 | 55 | 58 | 78 | f,b |  | Lil Wayne, Rick Ross
Number 3 and Number 7 | I'm the Problem | 2025 | 46 | 64 | 60 | d | U
20 Cigarettes | I'm the Problem | 2025 | 48 | 66 | 40 | s,d | U
Genesis | I'm the Problem | 2025 | 42 | 64 | 30 | o,d | U
I'm a Little Crazy | I'm the Problem | 2025 | 46 | 62 | 70 | d | U
Don't We | I'm the Problem | 2025 | 56 | 66 | 45 | s | S,U
Eyes Are Closed | I'm the Problem | 2025 | 44 | 62 | 50 | d | U
Not Good at Not | If I Know Me | 2018 | 42 | 60 | 50 | d | U
Redneck Love Song | If I Know Me | 2018 | 42 | 58 | 60 | d | U
`);

export const ARTIST_CATALOGS: ArtistCatalog[] = [
  { id: 'kanye-west', name: 'Kanye West', demand: 230_000, songs: KANYE },
  { id: 'drake', name: 'Drake', demand: 260_000, songs: DRAKE },
  { id: 'kendrick-lamar', name: 'Kendrick Lamar', demand: 240_000, songs: KENDRICK },
  { id: 'travis-scott', name: 'Travis Scott', demand: 240_000, songs: TRAVIS_SCOTT },
  { id: 'j-cole', name: 'J. Cole', demand: 210_000, songs: J_COLE },
  { id: 'eminem', name: 'Eminem', demand: 250_000, songs: EMINEM },
  { id: 'jay-z', name: 'Jay-Z', demand: 220_000, songs: JAY_Z },
  { id: 'the-weeknd', name: 'The Weeknd', demand: 250_000, songs: THE_WEEKND },
  { id: 'sza', name: 'SZA', demand: 200_000, songs: SZA },
  { id: 'beyonce', name: 'Beyoncé', demand: 230_000, songs: BEYONCE },
  { id: 'taylor-swift', name: 'Taylor Swift', demand: 280_000, songs: TAYLOR_SWIFT },
  { id: 'morgan-wallen', name: 'Morgan Wallen', demand: 270_000, songs: MORGAN_WALLEN },
];

export function getArtistCatalog(id: string): ArtistCatalog | undefined {
  return ARTIST_CATALOGS.find((catalog) => catalog.id === id);
}
