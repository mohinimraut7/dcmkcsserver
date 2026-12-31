// Writes a Marathi name in English letters, so a user ID can be made from it. English text comes back unchanged.
const pairs = (letters, sounds) => letters.split(' ').map((letter, i) => [letter, sounds.split(' ')[i]]);
const CONSONANTS = new Map(pairs('क ख ग घ ङ च छ ज झ ञ ट ठ ड ढ ण त थ द ध न प फ ब भ म य र ऱ ल ळ व श ष स ह', 'k kh g gh n ch chh j z n t th d dh n t th d dh n p ph b bh m y r r l l v sh sh s h'));
const VOWELS = new Map(pairs('अ आ इ ई उ ऊ ऋ ए ऐ ओ औ ऑ ॲ', 'a a i i u u ru e ai o au o a'));
const SIGNS = new Map(pairs('ा ि ी ु ू ृ े ै ो ौ ॉ ॅ ्', 'a i i u u ru e ai o au o a -'));
const isLetter = (char) => CONSONANTS.has(char) || VOWELS.has(char);

function toLatin(text) {
  const chars = [...text.normalize('NFC').replace(/[\u200c\u200d\u093c]/g, '')];
  return chars.map((char, i) => {
    if (VOWELS.has(char)) return VOWELS.get(char);
    if (SIGNS.has(char)) return SIGNS.get(char).replace('-', '');
    if (char === 'ं' || char === 'ँ') return 'n';
    if (!CONSONANTS.has(char)) return char;
    // The short "a" is spoken unless a vowel sign follows or the word ends here.
    const next = chars[i + 1];
    const silent = SIGNS.has(next) || !(isLetter(next) || next === 'ं' || next === 'ँ');
    return CONSONANTS.get(char) + (silent ? '' : 'a');
  }).join('');
}

module.exports = { toLatin };
