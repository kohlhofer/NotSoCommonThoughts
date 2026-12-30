---
title: "Agents That Draw"
description: "MapsAll was one of my first projects built with AI, in April 2025. What it could do then, and what agents do with it since I went back to it this month."
date: 2026-12-30
slug: agents-that-draw
tags: ["Projects", "Design", "Artificial Intelligence"]
image: /images/agents-that-draw/wardley-map.jpg
---

[MapsAll](https://www.mapsall.com) was one of my first projects with AI. The first commit is from April 7, 2025.

It started from a hypothesis. AI is great at understanding what we tell it, however messily we put it. Then it answers with a wall of text, and people are much better equipped to take in information spatially. On a map you see at a glance what belongs together. So I wanted to give the model a map to answer on.

I wrote about [the project](/blog/mapsall-project) that May, and about the hypothesis itself in [Embracing Interface Asymmetry](/blog/2025-11-04-the-ui-inversion) later that year.

## What It Could Do in 2025

The model behind it was GPT-4o mini, and it had two moves. You typed a prompt and it drew a whole map, or you selected a node and it added more below.

Everything else was up to you. It could not rename a node, move a branch or notice that two of them contradicted each other. My prompt told it to make 4 to 12 main branches, 3 to 6 levels deep, whatever the subject was. It answered with one block of JSON, which the app turned into a map.

![The MapsAll home page in 2025, with the headline Think Visually with AI Assistance next to a mind map of science fiction](/images/MapsAll.webp)

I worked on it until the beginning of June 2025. Then it sat there for a year and a half.

## December 2026

This month I went back to it with Claude, and the first big change was to take the AI out. MapsAll no longer has a model of its own. It has an MCP server, and you connect the agent you already use.

That agent gets 27 tools. It can read a map, add to it, move and connect nodes, write its reasons into the notes and look up what you changed since. You see each edit about a second after it happens, and you can work on the same map at the same time. So can other people, with agents of their own.

![A mind map of a team offsite with two people's names on the nodes they have selected, while one of their agents is adding to the agenda](/images/agents-that-draw/shared-map.jpg)

I also added a board view, so a mind map can be a kanban board that an agent works through card by card. Flowcharts are new this month too. When an agent edits one, it gets back a list of dead ends and loops with no way out.

## Wardley Maps

My friend [Aleksandar Simovic](https://simalexan.com) introduced me to Wardley maps, and they have proven a powerful tool for thinking strategically. I wrote about another of Simon Wardley's ideas in [Aptitude and Attitude](/blog/aptitude-and-attitude).

You start with a customer and what they need, and put everything that need depends on below it. Then you place each part from left to right by how evolved it is, from something nobody has done before to something you buy like electricity. Competition pushes the parts to the right over time. So the map also shows where things are heading, and in a way it lets you predict the future.

![A Wardley map of a bakery: signature recipes on the left to build, payments and flour on the right to buy, and red arrows for what is moving](/images/agents-that-draw/wardley-map.jpg)

Wardley maps are great for thinking. There is a [comparison of six Wardley mapping tools](https://fieldbw.com/blog/best-wardley-mapping-tools/), MapsAll included. [Give it a try](https://www.mapsall.com/wardley-map-editor), by hand or with [your own agent](https://www.mapsall.com/docs/agents). MapsAll is free for three maps.
