// import "dotenv/config";

// const subGenresRaw = await resSubGenre.json();

// const subGenres = {
//     universe_id: subGenresRaw.id,
//     genre_l1: subGenresRaw.genre_l1,
//     genre_l2: subGenresRaw.genre_l2
// }

// const platformsRaw = await resPlatforms.json();

// const platforms = {
//     desktopEnabled: platformsRaw.desktopEnabled,
//     mobileEnabled: platformsRaw.mobileEnabled,
//     tabletEnabled: platformsRaw.tabletEnabled,
//     consoleEnabled: platformsRaw.consoleEnabled,
//

//gets subgenres of a universe id


// const resSubGenre = await fetch(
//   "https://games.roblox.com/v1/games?universeIds=10776692342",
//   {
//     method: "GET",
//     headers: {
//       "x-api-key": process.env.ROBLOX_API_KEY,
//     },
//   },
// );

// //gets platform availability of universe id
// const resPlatforms = await fetch(
//   "https://apis.roblox.com/cloud/v2/universes/10776692342",
//   {
//     method: "GET",
//     headers: {
//       "x-api-key": process.env.ROBLOX_API_KEY,
//     },
//   },
// );


// const categories = [
//   "top-trending",
//   "up-and-coming",
//   "top-playing-now",
//   "top-earning",
// ];