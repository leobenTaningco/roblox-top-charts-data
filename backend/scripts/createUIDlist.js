import fs from "node:fs/promises";

const categories = [
  "top-trending",
  "up-and-coming",
  "top-playing-now",
  "top-earning",
];

async function getUniverseId(fileName, category) {
  const rawData = JSON.parse(
    await fs.readFile(`../data/${category}/${fileName}`, "utf8"),
  );

  const universeIDlist = rawData.games.map((game) => ({
    universeId: game.universeId,
  }));

  return universeIDlist;
}

async function createUIDlist() {
  const ids = new Set();

  for (const cat of categories) {
    const files = (await fs.readdir(`../data/${cat}`))
      .filter(
        (file) => file.startsWith("roblox-data") && file.endsWith(".json"),
      )
      .sort()
      .reverse();

    const latestFileName = files[0];

    const uIDlist = await getUniverseId(latestFileName, cat);

    uIDlist.forEach((e) => {
			ids.add(e.universeId)
		});
  }

	return ids;
}

async function main() {
	const uidList = await createUIDlist();
	// read existing uid from csv
	let existingUidCSV = new Set();
	const filePath ='../data/universe-ids.csv'

	try {
		const csvFile = await fs.readFile(filePath, 'utf8');
		existingUidCSV = new Set(
			csvFile.split(/\r?\n/).filter(Boolean)
		);
	} catch (error) {
		if(error.code !=='ENOENT') throw error;
	}

	const newIds = [...uidList]
		.map(String)
		.filter(uid=>!existingUidCSV.has(uid));

	if(newIds.length === 0){
		console.log('No new UIDs found.');
		return
	}

	await fs.appendFile(filePath, newIds.join('\n') + '\n');

	console.log("Added new values to csv file")
}

main();
