# Roblox Charts Scraper

[![Roblox Scraper](https://github.com/leobenTaningco/roblox-top-charts-data/actions/workflows/scraper.yml/badge.svg)](https://github.com/leobenTaningco/roblox-top-charts-data/actions/workflows/scraper.yml)

A Node.js-based scraper that collects Roblox chart data through Roblox's Explore API and saves historical JSON snapshots for future analysis.

The project is designed to periodically collect Roblox game statistics, allowing us to eventually track player activity, game popularity, and changes in chart rankings over time.

## Features
- Fetches Roblox chart data using Node.js native fetch().

- Collects data from multiple chart categories.

- Saves API responses as formatted JSON files.

- Organizes snapshots into category-specific directories.

- Generates timestamped filenames to prevent overwriting previous snapshots.

- Handles individual category failures without immediately terminating the entire scraping process.

- Supports scheduled execution through GitHub Actions.

## Currently Supported Categories
- top-trending
- up-and-coming
- top-playing-now
- top-earning

You can add your own to the ``categories`` list.

## Project Structure

```text
roblox-scraper/
├── .github/
│   └── workflows/
│       └── scraper.yml
├── data/
│   ├── top-trending/
│   ├── up-and-coming/
│   ├── top-playing-now/
│   └── top-earning/
├── scraper.js
├── package.json
└── README.md
