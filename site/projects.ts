import synced from './data/projects.json';

/**
 * The projects on the home page after Albums, which lives in this repo. They are the repos
 * pinned on my GitHub profile: change them there, not in site/data/ (scripts/sync_projects.py copies them in daily).
 */
const svgs = import.meta.glob<string>('./data/projects/*.svg', { query: '?raw', import: 'default', eager: true });
const pngs = import.meta.glob<string>('./data/projects/*.png', { query: '?url', import: 'default', eager: true });
export const projects = synced.map(project => ({
  ...project,
  svg: svgs[`./data/projects/${project.repo}.svg`],
  png: pngs[`./data/projects/${project.repo}.png`],
}));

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
