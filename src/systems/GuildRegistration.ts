import type { PlayerSave } from '../data/types';
import { guildById } from '../data/guilds';

export type GuildRegistrationResult =
  | { ok: true; cardName: string; guildName: string }
  | { ok: false; reason: 'wrong_place' | 'already_registered' | 'exam_not_started' | 'exam_incomplete' | 'invalid_name' | 'unknown_guild' };

/** A practical guild exam requires proof of a kill after the exam was issued. */
export function guildExamReady(save: Pick<PlayerSave, 'kills' | 'guildExamStarted' | 'guildExamBaselineKills'>): boolean {
  return save.guildExamStarted === true && save.kills > (save.guildExamBaselineKills ?? save.kills);
}

export function beginGuildExam(save: PlayerSave, insideGuildReception: boolean): boolean {
  if (!insideGuildReception || (save.guildId && guildById(save.guildId))) return false;
  save.guildExamStarted = true;
  save.guildExamPassed = false;
  save.guildExamBaselineKills = save.kills;
  return true;
}

export function registerAtGuild(save: PlayerSave, guildId: string, rawName: string, insideGuildReception: boolean): GuildRegistrationResult {
  if (!insideGuildReception) return { ok: false, reason: 'wrong_place' };
  if (save.guildId && guildById(save.guildId)) return { ok: false, reason: 'already_registered' };
  if (!save.guildExamStarted) return { ok: false, reason: 'exam_not_started' };
  if (!guildExamReady(save)) return { ok: false, reason: 'exam_incomplete' };
  const cleanName = rawName.trim().replace(/\s+/g, ' ').slice(0, 24);
  if (cleanName.length < 2) return { ok: false, reason: 'invalid_name' };
  const guild = guildById(guildId);
  if (!guild) return { ok: false, reason: 'unknown_guild' };

  save.guildId = guild.id;
  save.guildRank = 0;
  save.guildXp = 0;
  save.guildCardName = cleanName;
  save.guildExamPassed = true;
  const faction = save.factions.find(f => f.id === guild.faction);
  if (faction) { faction.joined = true; faction.rep = Math.max(faction.rep, 20); }
  else save.factions.push({ id: guild.faction, rep: 20, rank: 0, joined: true });
  return { ok: true, cardName: cleanName, guildName: guild.name };
}
