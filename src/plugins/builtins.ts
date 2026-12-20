import aiVibeCoder from "../../plugins/templates/ai-vibe-coder.json";
import gameDevelopment from "../../plugins/templates/game-development.json";
import webApp from "../../plugins/templates/web-app.json";
import { validatePluginManifest } from "./pluginUtils";

export const bundledPlugins = [aiVibeCoder, gameDevelopment, webApp].map(validatePluginManifest);
