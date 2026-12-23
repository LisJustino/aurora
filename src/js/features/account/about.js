// @ts-check
// O que a pessoa conta de si. Tudo é opcional, e os códigos são os que a conta já guardava.
import { applyWeightToWaterHabits } from '../habits/model.js';

export const GENDERS = [
  { value: 'f', title: 'Mulher' },
  { value: 'm', title: 'Homem' },
  { value: 'mtf', title: 'Mulher trans' },
  { value: 'ftm', title: 'Homem trans' },
  { value: 'trav', title: 'Travesti' },
  { value: 'nb', title: 'Pessoa não binária' },
  { value: 'o', title: 'Outro' },
  { value: 'n', title: 'Prefiro não dizer' },
];
export const WEIGHT_LIMITS = { min: 20, max: 400 };

/** @param {string} text @returns {number | null | undefined} nulo em branco, indefinido quando não é um peso */
export function readWeight(text) {
  const clean = text.replace(/\s|kg/gi, '').replace(',', '.');
  if (!clean) return null;
  const weight = Math.round(Number(clean) * 10) / 10;
  return weight >= WEIGHT_LIMITS.min && weight <= WEIGHT_LIMITS.max ? weight : undefined;
}

/** O peso muda a meta dos hábitos de água. @param {any} account @param {{ sex?: string, weightKg?: number | null }} about */
export function setAbout({ settings, habits }, about) {
  Object.assign(settings.profile, about);
  if (about.weightKg) applyWeightToWaterHabits(habits, about.weightKg, settings.profile.age);
}
