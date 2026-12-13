import fs from "node:fs";

try {
    // to get session ID
    const robloxURL = "https://www.roblox.com/charts/most-popular?age=all&country=all&device=all"

    const res = await fetch(robloxURL);

    if(!res.ok){
        throw new Error(`HTTP error: ${res.status}`);
    }

    //const sessID = finalURL.searchParams.get("discoverPageSessionInfo");
    const header = await res.text();
    console.log("Header is here")
    const sessID = header.match(/<head[^>]*data-machine-id="([^"]+)"/)?.[1];

    if(!sessID){
        throw new Error("No session ID found");
    }

    const categories = [
        "top-trending", "up-and-coming", "top-playing-now", "top-earning"
    ]

    var catCountSuccess = categories.length;

    for (const element of categories){
        try {
            const cat = element;
            console.log(`=====Listing for ${cat}=====`)
            const params = new URLSearchParams({
                age: "all",
                country: "all",
                device: "all",
                sessionid: sessID,
                sortID: element
            })

            const categorizedURL = `https://apis.roblox.com/explore-api/v1/get-sort-content?${params}`

            const response = await fetch(categorizedURL, {
                headers:{
                    Accept: "application/json"
                }
            });

            console.log(`Status: ${response.status}`)
            const data = await response.json();

            console.log(JSON.stringify(data, null, 2));

            try {
                fs.mkdirSync(`data/${cat}`, { recursive: true });

                const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

                fs.writeFileSync(
                    `data/${cat}/roblox-data-${timestamp}.json`,
                    JSON.stringify(data, null, 2)
                );
            } catch (error) {
                console.error(`Failed to save to directory: ${error.message}`)
            }
        } catch (error) {
            console.error(`Failed to scrape category: ${cat}: ${error.message}`);
            catCountSuccess--;
            continue;
        }
    }

    console.log(`${catCountSuccess}/${categories.length} categories successfully saved`)
} catch (error) {
    console.error(`Scraper initialization failed: ${error.message}`);
}   

