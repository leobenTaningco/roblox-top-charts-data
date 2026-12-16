import "dotenv/config";

const resPlatforms = await fetch(
  "https://apis.roblox.com/cloud/v2/universes/10776692342",
  {
    method: "GET",
    headers: {
      "x-api-key": process.env.ROBLOX_API_KEY,
    },
  },
);

const platformsRaw = await resPlatforms.json();

const platforms = {
    desktopEnabled: platformsRaw.desktopEnabled,
    mobileEnabled: platformsRaw.mobileEnabled,
    tabletEnabled: platformsRaw.tabletEnabled,
    consoleEnabled: platformsRaw.consoleEnabled,
}

