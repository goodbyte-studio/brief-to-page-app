/**
 * Publisher-documented public news feeds for research leads.
 * This catalogue contains metadata only. Importing it subscribes to nothing,
 * fetches nothing and does not grant permission to republish any feed item.
 */
export const FEED_DIRECTORY_CATEGORIES = [
  'Technology & software',
  'Product innovation',
  'Mobility & energy',
  'Outdoors & travel',
  'Science & environment',
  'Consumer interests',
  'Business & economy',
  'India',
] as const;

export type FeedDirectoryCategory = typeof FEED_DIRECTORY_CATEGORIES[number];
export type FeedDirectoryEntry = {
  id: string;
  name: string;
  category: FeedDirectoryCategory;
  tags: readonly FeedDirectoryCategory[];
  description: string;
  url: string;
  sourceUrl: string;
  rightsUrl: string;
  rightsNote: string;
  checkedAt: string;
  status: 'verified' | 'documented';
  verificationNote: string;
};

const checkedAt = '2026-12-24';
const verificationNote = 'Publisher-listed URL; live feed check could not resolve DNS in the build environment. Verify on refresh before using.';
type DocumentedEntry = Omit<FeedDirectoryEntry,'checkedAt'|'status'|'verificationNote'|'tags'> & {
  tags?: readonly FeedDirectoryCategory[];
};
function documented(entry: DocumentedEntry): FeedDirectoryEntry {
  return {
    ...entry,
    tags: Array.from(new Set([entry.category, ...(entry.tags ?? [])])),
    checkedAt,
    status: 'documented',
    verificationNote,
  };
}

const nist = {
  sourceUrl: 'https://www.nist.gov/pao/nist-rss-feeds',
  rightsUrl: 'https://www.nist.gov/copyrights-disclaimers',
  rightsNote: 'NIST information generally may be used unless marked copyrighted; cite NIST and check third-party material independently. Research leads only.',
};
const eia = {
  sourceUrl: 'https://www.eia.gov/tools/rssfeeds/',
  rightsUrl: 'https://www.eia.gov/about/copyrights_reuse.php',
  rightsNote: 'EIA public information may generally be reused with dated attribution. Photos, third-party content and marks are exceptions. Research leads only.',
};
const noaa = {
  sourceUrl: 'https://www.noaa.gov/rss-feeds',
  rightsUrl: 'https://library.noaa.gov/blogs/news-research-highlights/question-of-the-quarter-noaacopyright',
  rightsNote: 'Federal-only NOAA works are generally U.S. public domain; co-authored or separately credited material must be checked. Research leads only.',
};
const bls = {
  sourceUrl: 'https://www.bls.gov/feed/',
  rightsUrl: 'https://www.bls.gov/opub/copyright-information.htm',
  rightsNote: 'BLS public-domain statistics may generally be cited; copyrighted photos, illustrations and the agency emblem are excluded. Research leads only.',
};

export const FEED_DIRECTORY: readonly FeedDirectoryEntry[] = [
  documented({
    id:'android-developers', name:'Android Developers Blog', category:'Technology & software',
    tags:['Product innovation'], description:'Android releases, app development, platform and consumer-device updates.',
    url:'https://developer.android.com/static/blog/atom.xml', sourceUrl:'https://developer.android.com/blog',
    rightsUrl:'https://developer.android.com/license',rightsNote:'Android site content generally CC BY 2.5 unless noted; documentation/code has separate terms. Respect marks and exceptions. Research leads only.',
  }),
  documented({
    id:'wordpress-news', name:'WordPress.org News', category:'Technology & software',
    tags:['Business & economy'], description:'Official open-source publishing tools, releases and community announcements.',
    url:'https://wordpress.org/news/feed',sourceUrl:'https://wordpress.org/documentation/article/rss-block/',
    rightsUrl:'https://wordpress.org/about/license/',rightsNote:'Software GPL does not establish a licence for every news article or image. Editorial reuse rights uncertain; research leads only, do not reproduce posts.',
  }),
  documented({
    ...nist,id:'nist-electronics', name:'NIST Electronics', category:'Product innovation',
    tags:['Technology & software','Science & environment'], description:'Semiconductors, electronics research and emerging hardware standards.',
    url:'https://www.nist.gov/news-events/electronics/rss.xml',
  }),
  documented({
    ...nist,id:'nist-information-technology', name:'NIST Information Technology', category:'Technology & software',
    tags:['Science & environment'],description:'Computing, software and information technology research.',
    url:'https://www.nist.gov/news-events/information%20technology/rss.xml',
  }),
  documented({
    ...nist,id:'nist-transportation', name:'NIST Transportation', category:'Mobility & energy',
    tags:['Product innovation'],description:'Transport-related testing, engineering and measurement standards.',
    url:'https://www.nist.gov/news-events/transportation/rss.xml',
  }),
  documented({
    ...nist,id:'nist-manufacturing',name:'NIST Manufacturing Innovation',category:'Product innovation',
    tags:['Business & economy'],description:'Factory processes, manufacturing technologies and industry case studies.',
    url:'https://www.nist.gov/blogs/manufacturing-innovation-blog/rss.xml',
  }),
  documented({
    ...eia,id:'eia-today-in-energy', name:'EIA Today in Energy', category:'Mobility & energy',
    tags:['Business & economy','Science & environment'],description:'Energy markets, fuel, electricity and renewable-energy trends.',
    url:'https://www.eia.gov/rss/todayinenergy.xml',
  }),
  documented({
    ...eia,id:'eia-fuel-prices',name:'EIA Gasoline and Diesel',category:'Mobility & energy',
    tags:['Consumer interests','Business & economy'],description:'U.S. retail fuel price updates; not local India pump prices.',
    url:'https://www.eia.gov/petroleum/gasdiesel/includes/gas_diesel_rss.xml',
  }),
  documented({
    ...noaa,id:'noaa-coasts',name:'NOAA Coasts',category:'Outdoors & travel',
    tags:['Science & environment'],description:'Coastal environment, marine ecosystems and coastal resilience news.',
    url:'https://www.noaa.gov/taxonomy/term/282/feed',
  }),
  documented({
    ...noaa,id:'noaa-satellites',name:'NOAA Satellites',category:'Science & environment',
    tags:['Technology & software','Outdoors & travel'],description:'Satellite technology and Earth observation science.',
    url:'https://www.noaa.gov/taxonomy/term/232/feed',
  }),
  documented({
    ...noaa,id:'noaa-news',name:'NOAA News',category:'Science & environment',
    tags:['Outdoors & travel'],description:'Official weather, ocean, atmosphere and climate science news.',
    url:'https://www.noaa.gov/rss.xml',
  }),
  documented({
    ...bls,id:'bls-consumer-prices',name:'BLS Consumer Price Index',category:'Business & economy',
    tags:['Consumer interests'],description:'Official U.S. consumer-price and inflation releases.',
    url:'https://www.bls.gov/feed/cpi.rss',
  }),
  documented({
    ...bls,id:'bls-consumer-spending',name:'BLS Consumer Expenditures',category:'Consumer interests',
    tags:['Business & economy'],description:'Annual U.S. household spending and consumption survey releases.',
    url:'https://www.bls.gov/feed/cesan.rss',
  }),
  documented({
    id:'cpsc-recalls',name:'CPSC Product Recalls',category:'Consumer interests',
    tags:['Product innovation'],description:'Official U.S. consumer-product safety recalls; verify the latest notice.',
    url:'https://www.cpsc.gov/Newsroom/CPSC-RSS-Feed/Recalls-RSS',sourceUrl:'https://www.cpsc.gov/Newsroom/CPSC-RSS-Feed',
    rightsUrl:'https://www.cpsc.gov/About-CPSC/National-Injury-Information-Clearinghouse',
    rightsNote:'CPSC encourages recall information via official feeds and widgets. Third-party recall imagery and text may be restricted; research leads only.',
  }),
  documented({
    id:'fda-food-recalls',name:'FDA Food Safety Recalls',category:'Consumer interests',
    description:'Food product recall updates from the U.S. Food and Drug Administration.',
    url:'https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/food-safety-recalls/rss.xml',
    sourceUrl:'https://www.fda.gov/about-fda/contact-fda/subscribe-podcasts-and-news-feeds',
    rightsUrl:'https://www.fda.gov/about-fda/about-website/website-policies',
    rightsNote:'FDA website generally U.S. public domain unless noted and recommends linking to its current material. Verify current notices; research leads only.',
  }),
  documented({
    id:'jpl-news',name:'NASA JPL News',category:'Science & environment',
    tags:['Product innovation'],description:'Space exploration, robotics and mission engineering announcements.',
    url:'https://www.jpl.nasa.gov/feeds/news/',sourceUrl:'https://www.jpl.nasa.gov/rss/',
    rightsUrl:'https://www.jpl.nasa.gov/jpl-image-use-policy/',
    rightsNote:'JPL image policy has exceptions; article text rights may vary, especially because JPL is operated by Caltech. Research leads only, no image entitlement.',
  }),
  documented({
    id:'nps-smokies',name:'Great Smoky Mountains National Park',category:'Outdoors & travel',
    description:'Park news from the U.S. National Park Service; feed documentation is older.',
    url:'https://www.nps.gov/grsm/photosmultimedia/upload/rss1.xml',
    sourceUrl:'https://www.nps.gov/grsm/learn/photosmultimedia/newsfeed.htm',
    rightsUrl:'https://home.nps.gov/aboutus/disclaimer.htm',
    rightsNote:'NPS content can have third-party copyright, publicity or other conditions. Research leads only; verify park conditions directly.',
  }),
  documented({
    id:'pib-india',name:'Press Information Bureau India',category:'India',
    tags:['Business & economy','Product innovation','Mobility & energy','Outdoors & travel'],description:'Indian government announcements across industry, policy, transport and tourism.',
    url:'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1',
    sourceUrl:'https://www.pib.gov.in/ViewRss.aspx?lang=1&reg=1',
    rightsUrl:'https://www.pib.gov.in/ContentPage.aspx?lang=1&menuid=754&reg=24',
    rightsNote:'PIB allows accurate nonmisleading use with prominent attribution; third-party works excluded. Research leads only, verify context.',
  }),
];

/** Pure filtering; selecting a category never adds or fetches a subscription. */
export function feedsForCategory(category: FeedDirectoryCategory | 'All'): readonly FeedDirectoryEntry[] {
  return category === 'All' ? FEED_DIRECTORY : FEED_DIRECTORY.filter(feed => feed.tags.includes(category));
}
