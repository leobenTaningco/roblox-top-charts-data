import "dotenv/config";
import fs from "node:fs/promises"
import { json2csv } from 'json-2-csv';

async function getPlatform(uid){
  const resPlatform = await fetch(
    `https://apis.roblox.com/cloud/v2/universes/${uid}`,
    {
      method: "GET",
      headers: {
        "x-api-key": process.env.ROBLOX_API_KEY,
      },
    },
  );

  //check if the rate limit has been hit
  if (resPlatform.status===429){
    throw new Error("Rate limited");
  }
  
  const platformDataJSON = await resPlatform.json();
  const data = {
    desktopEnabled: platformDataJSON.desktopEnabled,
    mobileEnabled: platformDataJSON.mobileEnabled,
    tabletEnabled: platformDataJSON.tabletEnabled,
    consoleEnabled: platformDataJSON.consoleEnabled
  }

  return data;
}

// progress bar just so im not in the dark for 5 minutes
function showProgress(current, total) {
  const percent = Math.floor((current / total) * 100);
  const barLength = 30;
  const filled = Math.floor((percent / 100) * barLength);

  const bar = '█'.repeat(filled) + '░'.repeat(barLength - filled);

  process.stdout.write(`\r[${bar}] ${percent}% (${current}/${total})`);
}

// to avoid being rate limited since we can only
// send one UID request at a time 
function sleep(ms){
  return new Promise(resolve=> setTimeout(resolve,ms));
}

//to read each line of universe-ids.csv

export async function updatePlatforms(uids){
    const platformsFilePath = "./data/platforms.csv"
    const allPlatforms = [];              
    for(let i=0; i<uids.length; i++){
    const response = await getPlatform(uids[i]);
    
    await fs.appendFile(genresFilePath, '\n', 'utf8');

    allPlatforms.push({
        universeId: uids[i],
        ...response
    })

    showProgress(i+1, uids.length);
    await sleep(750)
    }

    const csvContent = json2csv(allPlatforms,{
        prependHeader: false
    });
    await fs.appendFile(platformsFilePath, csvContent, 'utf8');

    console.log('\nDone!');
    await fs.appendFile(platformsFilePath, '\n', 'utf8');
}