import type { Dict } from './i18nTypes';

/** Landmarks are one-use stories; their prose is translated like events. */
export const LANDMARKS_I18N: Dict = {
  'Épave de sonde': ['Probe wreck', 'Relitto di sonda', 'Sondenwrack', 'Restos de sonda'],
  'Une coque de sonde affleure sous la cendre. Son transpondeur clignote encore, comme un dernier souffle.': [
    'A probe hull breaks through the ash. Its transponder still blinks, like a last breath.',
    'Uno scafo di sonda affiora sotto la cenere. Il trasponder lampeggia ancora, come un ultimo respiro.',
    'Ein Sondenschiff ragt aus der Asche. Sein Transponder blinkt noch, wie ein letzter Atemzug.',
    'Un casco de sonda asoma bajo la ceniza. Su transpondedor aún parpadea, como un último aliento.',
  ],
  'Fouiller la coque': ['Search the hull', 'Frugare lo scafo', 'Den Rumpf durchsuchen', 'Registrar el casco'],
  '+35 ferrite · +12 R&D': ['+35 ferrite · +12 R&D', '+35 ferrite · +12 R&S', '+35 Ferrit · +12 F&E', '+35 ferrita · +12 I+D'],
  'Écouter la balise': ['Listen to the beacon', 'Ascoltare la balise', 'Die Bake abhören', 'Escuchar la baliza'],
  '+22 R&D · entrée xéno': ['+22 R&D · xeno entry', '+22 R&S · voce xeno', '+22 F&E · Xeno-Eintrag', '+22 I+D · entrada xeno'],
  'Les panneaux cèdent. Sous la coque, un compartiment intact : du ferrite et des relevés encore lisibles.': [
    'The panels give way. Beneath the hull, an intact compartment: ferrite and still-legible readings.',
    'I pannelli cedono. Sotto lo scafo, un compartimento intatto: ferrite e letture ancora leggibili.',
    'Die Platten geben nach. Unter dem Rumpf ein intakter Raum: Ferrit und noch lesbare Messungen.',
    'Los paneles ceden. Bajo el casco, un compartimento intacto: ferrita y lecturas aún legibles.',
  ],
  'La balise répète une coordonnée qui n’existe pas sur vos cartes. Les chercheurs la consignent avec soin.': [
    'The beacon repeats a coordinate that exists on none of your maps. The researchers record it carefully.',
    'La balise ripete una coordinata che non esiste sulle vostre mappe. I ricercatori la annotano con cura.',
    'Die Bake wiederholt eine Koordinate, die auf keiner eurer Karten existiert. Die Forscher notieren sie sorgfältig.',
    'La baliza repite una coordenada que no existe en vuestros mapas. Los investigadores la anotan con cuidado.',
  ],

  'Monolithe de veille': ['Watcher monolith', 'Monolite di guardia', 'Wächter-Monolith', 'Monolito vigía'],
  'Une lame de cristal haut comme trois colons. Sa surface change quand personne ne la regarde.': [
    'A crystal blade as tall as three colonists. Its surface changes when no one is looking.',
    'Una lama di cristallo alta come tre coloni. La sua superficie cambia quando nessuno guarda.',
    'Eine Kristallklinge, so hoch wie drei Kolonisten. Ihre Oberfläche verändert sich, wenn niemand hinsieht.',
    'Una hoja de cristal tan alta como tres colonos. Su superficie cambia cuando nadie mira.',
  ],
  'Lire les glyphes': ['Read the glyphs', 'Leggere i glifi', 'Die Glyphen lesen', 'Leer los glifos'],
  '+28 R&D · moral +3': ['+28 R&D · morale +3', '+28 R&S · morale +3', '+28 F&E · Moral +3', '+28 I+D · moral +3'],
  'Toucher la pierre': ['Touch the stone', 'Toccare la pietra', 'Den Stein berühren', 'Tocar la piedra'],
  '+12 biomasse · moral −2': ['+12 biomass · morale −2', '+12 biomassa · morale −2', '+12 Biomasse · Moral −2', '+12 biomasa · moral −2'],
  'Les glyphes se réorganisent en une phrase : « Vous êtes arrivés plus tôt que les autres. »': [
    'The glyphs rearrange into a sentence: “You arrived earlier than the others.”',
    'I glifi si riorganizzano in una frase: «Siete arrivati prima degli altri.»',
    'Die Glyphen ordnen sich zu einem Satz: „Ihr seid früher angekommen als die anderen.“',
    'Los glifos se reorganizan en una frase: «Llegasteis antes que los demás».',
  ],
  'La pierre est tiède. Pendant une seconde, chaque colon voit la même plaine sous deux lunes.': [
    'The stone is warm. For a second, every colonist sees the same plain under two moons.',
    'La pietra è tiepida. Per un secondo, ogni colono vede la stessa pianura sotto due lune.',
    'Der Stein ist warm. Für eine Sekunde sieht jeder Kolonist dieselbe Ebene unter zwei Monden.',
    'La piedra está tibia. Durante un segundo, cada colono ve la misma llanura bajo dos lunas.',
  ],

  'Geyser de méthane': ['Methane geyser', 'Geyser di metano', 'Methan-Geysir', 'Géiser de metano'],
  'Une colonne de vapeur jaillit du glacier à intervalles réguliers. Le sol tremble avant chaque éruption.': [
    'A column of steam bursts from the glacier at regular intervals. The ground trembles before every eruption.',
    'Una colonna di vapore sgorga dal ghiacciaio a intervalli regolari. Il suolo trema prima di ogni eruzione.',
    'Eine Dampfsäule schießt in regelmäßigen Abständen aus dem Gletscher. Der Boden bebt vor jedem Ausbruch.',
    'Una columna de vapor brota del glaciar a intervalos regulares. El suelo tiembla antes de cada erupción.',
  ],
  'Capter la vapeur': ['Capture the steam', 'Catturare il vapore', 'Den Dampf auffangen', 'Capturar el vapor'],
  '+30 eau · pas de risque': ['+30 water · no risk', '+30 acqua · nessun rischio', '+30 Wasser · kein Risiko', '+30 agua · sin riesgo'],
  'Sonder la cheminée': ['Probe the vent', 'Sondare il camino', 'Den Schlot sondieren', 'Sondear la chimenea'],
  '+18 cristal · moral −3': ['+18 crystal · morale −3', '+18 cristallo · morale −3', '+18 Kristall · Moral −3', '+18 cristal · moral −3'],
  'Les condensateurs se remplissent. L’eau a un goût de pierre, mais elle est propre.': [
    'The condensers fill. The water tastes of stone, but it is clean.',
    'I condensatori si riempiono. L’acqua sa di pietra, ma è pulita.',
    'Die Kondensatoren füllen sich. Das Wasser schmeckt nach Stein, ist aber sauber.',
    'Los condensadores se llenan. El agua sabe a piedra, pero está limpia.',
  ],
  'Le forage ramène des éclats de cristal et une odeur qui donne mal à la tête à toute la colonie.': [
    'The drill brings up crystal shards and a smell that gives the whole colony a headache.',
    'La trivella riporta schegge di cristallo e un odore che fa venire mal di testa a tutta la colonia.',
    'Der Bohrer bringt Kristallsplitter und einen Geruch hoch, der der ganzen Kolonie Kopfschmerzen macht.',
    'La perforadora trae esquirlas de cristal y un olor que da dolor de cabeza a toda la colonia.',
  ],

  'Ruine des premiers colons': ['Ruins of the first colonists', 'Rovine dei primi coloni', 'Ruine der ersten Kolonisten', 'Ruinas de los primeros colonos'],
  'Des murs trop droits pour être naturels. Quelqu’un a vécu ici avant vous, et n’est jamais reparti.': [
    'Walls too straight to be natural. Someone lived here before you, and never left.',
    'Muri troppo dritti per essere naturali. Qualcuno ha vissuto qui prima di voi, e non è mai ripartito.',
    'Mauern zu gerade für die Natur. Jemand lebte hier vor euch und ist nie gegangen.',
    'Muros demasiado rectos para ser naturales. Alguien vivió aquí antes que vosotros y nunca se fue.',
  ],
  'Descendre dans la citerne': ['Descend into the cistern', 'Scendere nella cisterna', 'In die Zisterne steigen', 'Bajar a la cisterna'],
  '+25 ferrite · +18 R&D': ['+25 ferrite · +18 R&D', '+25 ferrite · +18 R&S', '+25 Ferrit · +18 F&E', '+25 ferrita · +18 I+D'],
  'Honorer les noms': ['Honour the names', 'Onorare i nomi', 'Die Namen ehren', 'Honrar los nombres'],
  'moral +12': ['morale +12', 'morale +12', 'Moral +12', 'moral +12'],
  'La citerne contient des outils, un journal et assez de pièces pour réparer une nacelle.': [
    'The cistern holds tools, a journal and enough parts to repair a shuttle.',
    'La cisterna contiene attrezzi, un diario e abbastanza pezzi per riparare una navetta.',
    'Die Zisterne enthält Werkzeug, ein Tagebuch und genug Teile, um ein Shuttle zu reparieren.',
    'La cisterna contiene herramientas, un diario y piezas suficientes para reparar una lanzadera.',
  ],
  'Les noms sont gravés dans le basalte. La colonie ajoute le sien, puis remonte en silence.': [
    'The names are carved into the basalt. The colony adds its own, then climbs back in silence.',
    'I nomi sono incisi nel basalto. La colonia aggiunge il proprio, poi risale in silenzio.',
    'Die Namen sind in den Basalt gemeißelt. Die Kolonie fügt ihren hinzu und steigt schweigend hinauf.',
    'Los nombres están grabados en el basalto. La colonia añade el suyo y sube en silencio.',
  ],
};
