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
Through the Wire | The College Dropout | 2004 | 80 | 85 | 62 | l | S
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
Marvins Room | Take Care | 2011 | 80 | 90 | 38 | s | S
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
Know Yourself | If You're Reading This It's Too Late | 2015 | 80 | 85 | 85 | b |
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
Fair Trade | Certified Lover Boy | 2021 | 72 | 75 | 62 | s,f | | Travis Scott
Way 2 Sexy | Certified Lover Boy | 2021 | 75 | 55 | 82 | b,f | S | Future, Young Thug
Jimmy Cooks | Honestly, Nevermind | 2022 | 72 | 75 | 88 | b,f,o | C | 21 Savage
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

const TRAVIS_SCOTT = parseRows('travis-scott', 'Travis Scott', `
Days Before Rodeo: The Prayer | Days Before Rodeo | 2014 | 40 | 85 | 60 | i,d | O
Drugs You Should Try It | Days Before Rodeo | 2014 | 45 | 85 | 45 | s,d |
Skyfall | Days Before Rodeo | 2014 | 45 | 80 | 80 | b,f | | Young Thug
Oh My Dis Side | Rodeo | 2015 | 55 | 85 | 68 | i,f,d | | Quavo
3500 | Rodeo | 2015 | 60 | 82 | 72 | b,f | S | Future, 2 Chainz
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
goosebumps | Birds in the Trap Sing McKnight | 2016 | 93 | 90 | 75 | l,b,f | S | Kendrick Lamar
first take | Birds in the Trap Sing McKnight | 2016 | 40 | 75 | 45 | s,f | | Bryson Tiller
pick up the phone | Birds in the Trap Sing McKnight | 2016 | 80 | 80 | 75 | l,f | S | Young Thug, Quavo
lose | Birds in the Trap Sing McKnight | 2016 | 40 | 82 | 50 | s,d |
guidance | Birds in the Trap Sing McKnight | 2016 | 35 | 78 | 55 | o,d |
wonderful | Birds in the Trap Sing McKnight | 2016 | 50 | 82 | 50 | o,s,f | C | The Weeknd
STARGAZING | Astroworld | 2018 | 82 | 92 | 78 | i,b | O
CAROUSEL | Astroworld | 2018 | 65 | 85 | 72 | i,b |
SICKO MODE | Astroworld | 2018 | 99 | 92 | 92 | l,b,f | S | Drake
STOP TRYING TO BE GOD | Astroworld | 2018 | 60 | 95 | 50 | s,d |
NO BYSTANDERS | Astroworld | 2018 | 72 | 80 | 92 | b |
SKELETONS | Astroworld | 2018 | 55 | 85 | 62 | s,d |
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
Land of the Snakes | Born Sinner | 2013 | 50 | 82 | 75 | b |
Power Trip | Born Sinner | 2013 | 85 | 82 | 65 | l,s,f | S | Miguel
Runaway | Born Sinner | 2013 | 40 | 82 | 55 | s,d |
She Knows | Born Sinner | 2013 | 62 | 80 | 62 | s,f | S | Amber Coffman
Forbidden Fruit | Born Sinner | 2013 | 55 | 85 | 65 | f | | Kendrick Lamar
Crooked Smile | Born Sinner | 2013 | 78 | 82 | 62 | l,f | S | TLC
Let Nas Down | Born Sinner | 2013 | 45 | 92 | 55 | s,d |
Born Sinner | Born Sinner | 2013 | 45 | 85 | 60 | o,f | C | James Fauntleroy
January 28th | 2014 Forest Hills Drive | 2014 | 65 | 88 | 70 | i |
Wet Dreamz | 2014 Forest Hills Drive | 2014 | 85 | 85 | 72 | l,b | S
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
Immortal | 4 Your Eyez Only | 2016 | 60 | 85 | 75 | b,d |
Deja Vu | 4 Your Eyez Only | 2016 | 68 | 78 | 65 | l,s | S
Ville Mentality | 4 Your Eyez Only | 2016 | 40 | 85 | 45 | s,d |
Neighbors | 4 Your Eyez Only | 2016 | 70 | 88 | 72 | b |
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
My Life | The Off-Season | 2021 | 75 | 82 | 75 | b,f | | 21 Savage, Morray
Applying Pressure | The Off-Season | 2021 | 50 | 88 | 78 | b,d |
100 Mil' | The Off-Season | 2021 | 50 | 80 | 72 | f | | Bas
Pride Is the Devil | The Off-Season | 2021 | 72 | 85 | 62 | s,f | | Lil Baby
The Climb Back | The Off-Season | 2021 | 65 | 88 | 78 | l,b | S
Hunger on Hillside | The Off-Season | 2021 | 40 | 85 | 50 | o,f,d | C | Bas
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
Sing for the Moment | The Eminem Show | 2002 | 80 | 88 | 68 | l,s | S
Superman | The Eminem Show | 2002 | 72 | 72 | 55 | s,f | S | Dina Rae
'Till I Collapse | The Eminem Show | 2002 | 95 | 92 | 92 | b,f,o | | Nate Dogg
Lose Yourself | 8 Mile | 2002 | 99 | 98 | 90 | l,b | S
Never Enough | Encore | 2004 | 45 | 72 | 80 | b,f | | 50 Cent, Nate Dogg
Like Toy Soldiers | Encore | 2004 | 75 | 85 | 62 | l | S
Mosh | Encore | 2004 | 55 | 88 | 75 | b,d |
Mockingbird | Encore | 2004 | 88 | 90 | 45 | s,o | S
3 a.m. | Relapse | 2009 | 62 | 78 | 82 | i,b | S
Beautiful | Relapse | 2009 | 62 | 85 | 50 | s,o | S
Crack a Bottle | Relapse | 2009 | 72 | 70 | 80 | b,f | S | Dr. Dre, 50 Cent
Cold Wind Blows | Recovery | 2010 | 50 | 82 | 82 | i,d | O
Going Through Changes | Recovery | 2010 | 55 | 88 | 60 | s,d |
Not Afraid | Recovery | 2010 | 92 | 82 | 80 | l,b | S
No Love | Recovery | 2010 | 72 | 80 | 85 | b,f | S | Lil Wayne
Space Bound | Recovery | 2010 | 60 | 88 | 50 | s,d |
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
`);

const JAY_Z = parseRows('jay-z', 'Jay-Z', `
Can't Knock the Hustle | Reasonable Doubt | 1996 | 62 | 90 | 68 | i,f | O,S | Mary J. Blige
Dead Presidents II | Reasonable Doubt | 1996 | 60 | 92 | 65 | b,d |
Feelin' It | Reasonable Doubt | 1996 | 52 | 88 | 55 | s,d,f | S | Mecca
Brooklyn's Finest | Reasonable Doubt | 1996 | 55 | 92 | 75 | b,d,f | | The Notorious B.I.G.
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
Girls, Girls, Girls | The Blueprint | 2001 | 70 | 78 | 65 | l,s | S
U Don't Know | The Blueprint | 2001 | 52 | 90 | 80 | b,d |
Heart of the City (Ain't No Love) | The Blueprint | 2001 | 58 | 92 | 65 | s,d |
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
`);

const THE_WEEKND = parseRows('the-weeknd', 'The Weeknd', `
High for This | Trilogy | 2012 | 55 | 88 | 50 | i,s,d | O
Wicked Games | Trilogy | 2012 | 78 | 90 | 52 | l,s | S
The Morning | Trilogy | 2012 | 62 | 90 | 58 | s,d |
House of Balloons / Glass Table Girls | Trilogy | 2012 | 52 | 92 | 75 | b,d |
Professional | Kiss Land | 2013 | 38 | 85 | 55 | i,d | O
Belong to the World | Kiss Land | 2013 | 45 | 80 | 60 | l,d | S
Live For | Kiss Land | 2013 | 55 | 72 | 70 | f | S | Drake
Wanderlust | Kiss Land | 2013 | 42 | 82 | 75 | b,d |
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
Party Monster | Starboy | 2016 | 72 | 78 | 70 | l,s | S
False Alarm | Starboy | 2016 | 62 | 72 | 95 | b | S
Reminder | Starboy | 2016 | 68 | 78 | 75 | l,b | S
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
Go Gina | Ctrl | 2017 | 50 | 85 | 72 | b,d |
Garden (Say It Like Dat) | Ctrl | 2017 | 68 | 88 | 50 | s | S
Broken Clocks | Ctrl | 2017 | 78 | 90 | 62 | l | S
Anything | Ctrl | 2017 | 45 | 82 | 68 | d |
Wavy (Interlude) | Ctrl | 2017 | 35 | 75 | 50 | s,f | | James Fauntleroy
Normal Girl | Ctrl | 2017 | 55 | 85 | 58 | s,d |
Pretty Little Birds | Ctrl | 2017 | 48 | 88 | 40 | s,f,d | | Isaiah Rashad
20 Something | Ctrl | 2017 | 58 | 92 | 35 | o,s,d | C
SOS | SOS | 2022 | 55 | 85 | 75 | i,b | O
Kill Bill | SOS | 2022 | 99 | 90 | 62 | l | S
Seek & Destroy | SOS | 2022 | 60 | 85 | 72 | i,b,d |
Low | SOS | 2022 | 78 | 80 | 85 | b |
Love Language | SOS | 2022 | 58 | 82 | 50 | s |
Blind | SOS | 2022 | 72 | 88 | 40 | s |
Used | SOS | 2022 | 50 | 78 | 60 | f,d | | Don Toliver
Snooze | SOS | 2022 | 93 | 90 | 52 | l,s | S
Notice Me | SOS | 2022 | 55 | 85 | 70 | b,d |
Gone Girl | SOS | 2022 | 50 | 85 | 45 | s,d |
Smoking on My Ex Pack | SOS | 2022 | 50 | 80 | 80 | b,i |
Ghost in the Machine | SOS | 2022 | 55 | 88 | 50 | s,f,d | | Phoebe Bridgers
F2F | SOS | 2022 | 55 | 78 | 88 | b |
Nobody Gets Me | SOS | 2022 | 75 | 85 | 40 | s,l | S
Conceited | SOS | 2022 | 45 | 78 | 72 | b |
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
Love On Top | 4 | 2011 | 88 | 90 | 75 | l,b | S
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
Sorry | Lemonade | 2016 | 80 | 90 | 75 | l,b | S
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
End Game | reputation | 2017 | 70 | 70 | 75 | f,b | S | Ed Sheeran, Future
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
Thinkin' Bout Me | One Thing at a Time | 2023 | 82 | 78 | 75 | l,b | S
Everything I Love | One Thing at a Time | 2023 | 80 | 78 | 84 | l,b | S
Man Made a Bar | One Thing at a Time | 2023 | 65 | 78 | 68 | f,s | S | Eric Church
Cowgirls | One Thing at a Time | 2023 | 50 | 75 | 72 | f | | Ernest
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
