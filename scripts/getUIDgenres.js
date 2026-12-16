import "dotenv/config";
import fs from "node:fs/promises"
import { json2csv } from 'json-2-csv';

async function getGenre(uid){
  const resSubGenre = await fetch(
    `https://games.roblox.com/v1/games?universeIds=${uid}`,
    {
      method: "GET",
      headers: {
        "x-api-key": process.env.ROBLOX_API_KEY,
      },
    },
  );
  
  const rawDataJSON = await resSubGenre.json();
  const rawData = rawDataJSON.data;

  const data = rawData.map(game=>({
    id: game.id,
    genre_l1: game.genre_l1,
    genre_l2: game.genre_l2
  }))

  return data;
}

// divide the file by x each group
function chunkArray(arr,size){
  if(size<=0) return [];

  const chunks = [];
  for(let i=0; i<arr.length; i+=size){
    chunks.push(arr.slice(i,i+size));
  };

  return chunks;
}

//to read each line of universe-ids.csv
const uidFilePath = '../data/universe-ids.csv';
const genresFilePath = '../data/genres.csv'
const uidFile = await fs.readFile(uidFilePath, 'utf8');
const uids = uidFile.split(/\r?\n/)
              .filter(Boolean);

const batches = chunkArray(uids, 50); // 50 UIDs per req is the limit
for(const batch of batches){
  const uidToGet = batch.join(',');
  const response = await getGenre(uidToGet);
  
  const csvContents = json2csv(response);
  await fs.appendFile(genresFilePath, csvContents); 
}

