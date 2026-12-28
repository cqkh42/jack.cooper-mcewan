/** The projects on the home page, best first. The first gets the wide card, with the album covers. */
export const projects = [
  { href: '/albums', name: 'Albums', about: '1,001 albums to hear, and what I’ve made of them so far.', art: 'covers' },
  { href: 'https://cqkh42.github.io/k_means/', name: 'K-means clustering', about: 'Watch the algorithm sort points into groups, one step at a time.', art: 'clusters' },
  { href: 'https://github.com/cqkh42/advent-of-code', name: 'Advent of Code', about: 'My Python solutions to the December puzzles.', art: 'tree' },
] as const;

/** Favourites from the albums page, on Spotify's CDN like the covers there. */
const cover = (id: string) => `https://i.scdn.co/image/${id}`;
export const covers = [
  cover('12fe04b0eb5ba5ecbfa9f508da60c2669719102e'), // Rumours
  cover('ab67616d00001e02f6c46838e4425ea96e2562fe'), // Gorillaz
  cover('ab67616d00001e02fbc71c99f9c1296c56dd51b6'), // Nevermind
  cover('ab67616d00001e02e8a1ae591befe4bb0a9261ab'), // Get Behind Me Satan
  cover('ab67616d00001e0248a95897fd91eb34032a93e3'), // xx
  cover('6c11873c57173ec992aca45083c60ae1e5c5f685'), // Modern Life Is Rubbish
  cover('ab67616d00001e02d511ade57070cf7064a24f59'), // Myths Of The Near Future
  cover('ab67616d00001e02ccdddd46119a4ff53eaf1f5d'), // Hot Fuss
];
