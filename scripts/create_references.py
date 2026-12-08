from PIL import Image, ImageDraw
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'assets'

def canvas():
    im = Image.new('RGB', (1024, 1024), '#f4f2ed')
    d = ImageDraw.Draw(im)
    d.line((80, 950, 944, 950), fill='#b5b0a8', width=3)
    return im, d

def guard():
    im, d = canvas()
    # Referencia original medida: altura 1.85 m, proporciones 7.2 cabezas.
    d.ellipse((437, 100, 587, 250), fill='#b9c5d2', outline='#273446', width=6)
    d.rectangle((440, 184, 584, 213), fill='#293a50')
    d.rectangle((470, 212, 554, 238), fill='#e4b695')
    d.polygon([(496, 95), (512, 45), (528, 95)], fill='#a83c4c')
    d.polygon([(428, 245), (596, 245), (632, 390), (582, 520), (442, 520), (392, 390)], fill='#526b89', outline='#26384e', width=7)
    d.polygon([(460, 270), (564, 270), (582, 405), (548, 468), (476, 468), (442, 405)], fill='#b9c5d2', outline='#34475b', width=5)
    d.line((512, 270, 512, 470), fill='#d8b46a', width=12)
    for y in (310, 365, 420): d.ellipse((503, y-7, 517, y+7), fill='#f4d77d')
    # Hombreras y brazos articulados.
    for box in [(370,260,432,330),(592,260,654,330)]: d.ellipse(box, fill='#aebdcb', outline='#304258', width=5)
    d.polygon([(385,320),(433,326),(419,530),(375,530)], fill='#526b89', outline='#2a3b50', width=5)
    d.polygon([(591,326),(639,320),(649,530),(605,530)], fill='#526b89', outline='#2a3b50', width=5)
    d.rectangle((370,510,422,555), fill='#4a362b', outline='#2b2422', width=4)
    d.rectangle((602,510,654,555), fill='#4a362b', outline='#2b2422', width=4)
    # Cinturón, faldón y piernas.
    d.rectangle((419,480,605,525), fill='#4b3428', outline='#2c2521', width=4)
    d.rectangle((500,490,534,522), fill='#d8b46a')
    d.polygon([(432,525),(592,525),(574,630),(450,630)], fill='#354a67', outline='#28394f', width=5)
    d.polygon([(448,610),(505,610),(493,850),(435,850)], fill='#3c4c60', outline='#263445', width=6)
    d.polygon([(519,610),(576,610),(589,850),(531,850)], fill='#3c4c60', outline='#263445', width=6)
    d.rectangle((427,780,498,865), fill='#aebdcb', outline='#34475b', width=5)
    d.rectangle((526,780,597,865), fill='#aebdcb', outline='#34475b', width=5)
    d.polygon([(425,850),(499,850),(510,930),(407,930)], fill='#45342b', outline='#2c2521', width=6)
    d.polygon([(525,850),(599,850),(617,930),(514,930)], fill='#45342b', outline='#2c2521', width=6)
    # Escudo y lanza: siluetas independientes.
    d.polygon([(300,350),(392,330),(415,390),(400,580),(346,650),(292,580),(277,390)], fill='#536c88', outline='#d8b46a', width=9)
    d.polygon([(325,410),(370,400),(375,520),(346,555),(317,520)], fill='#d8b46a')
    d.rectangle((704,140,717,894), fill='#6b4b31')
    d.polygon([(690,150),(710,50),(731,150)], fill='#b9c5d2', outline='#33475a', width=4)
    d.rectangle((680,480,739,500), fill='#d8b46a')
    out = ROOT/'CH_GuildGuard'/'ref'/'front.png'; out.parent.mkdir(parents=True, exist_ok=True); im.save(out)

def house():
    im, d = canvas()
    # Vista tres cuartos original, 10 m de ancho por 8 m de alto.
    d.polygon([(170,450),(540,330),(850,500),(480,650)], fill='#7f7469')
    d.polygon([(170,450),(480,650),(480,900),(170,710)], fill='#d6c5a5', outline='#564a3e', width=6)
    d.polygon([(480,650),(850,500),(850,750),(480,900)], fill='#b9a88e', outline='#564a3e', width=6)
    # Entramado de madera.
    for poly in [[(185,490),(465,660),(465,690),(185,520)],[(495,675),(835,545),(835,575),(495,705)],[(210,520),(240,535),(240,755),(210,740)],[(405,615),(435,630),(435,835),(405,820)],[(550,610),(580,600),(580,805),(550,820)],[(740,530),(770,520),(770,735),(740,745)]]:
        d.polygon(poly, fill='#61432e')
    # Tejado a dos aguas con tejas.
    d.polygon([(130,440),(465,170),(570,330),(480,650),(170,450)], fill='#98493b', outline='#54332c', width=7)
    d.polygon([(465,170),(850,390),(850,500),(570,330)], fill='#70362f', outline='#54332c', width=7)
    for y in range(275, 560, 55): d.line((190+y//5,y,500+y//8,y+80), fill='#c06a55', width=5)
    d.rectangle((650,200,720,365), fill='#80756a', outline='#514940', width=5)
    d.rectangle((635,185,735,220), fill='#a09383')
    # Puerta y ventanas cálidas.
    d.polygon([(285,650),(370,690),(370,840),(285,795)], fill='#503426', outline='#2e2723', width=6)
    d.polygon([(300,680),(355,705),(355,745),(300,720)], fill='#ffc86a')
    d.ellipse((340,755,350,765), fill='#d8b46a')
    for x,y in [(205,535),(410,635),(530,605),(700,530)]:
        d.rectangle((x,y,x+62,y+70), fill='#ffcf78', outline='#59422f', width=7)
        d.line((x+31,y,x+31,y+70), fill='#71503a', width=5)
        d.line((x,y+35,x+62,y+35), fill='#71503a', width=5)
    # Zócalo de piedra.
    for x in range(175,460,55): d.rectangle((x,780,x+48,825), fill='#837c71', outline='#5c554d', width=2)
    out = ROOT/'AR_GuildHouse'/'ref'/'threequarter.png'; out.parent.mkdir(parents=True, exist_ok=True); im.save(out)

def wolf():
    im, d = canvas()
    # Cuadrúpedo lateral, 1.35 m a la cruz, 2.2 m de longitud.
    d.ellipse((230,350,730,660), fill='#65717e', outline='#303943', width=7)
    d.ellipse((290,390,670,600), fill='#7f8b96')
    d.polygon([(650,410),(790,280),(900,300),(930,400),(875,480),(745,510)], fill='#6c7885', outline='#303943', width=7)
    d.polygon([(740,310),(755,190),(805,300)], fill='#52606e', outline='#303943', width=6)
    d.polygon([(805,300),(860,200),(865,340)], fill='#52606e', outline='#303943', width=6)
    d.polygon([(830,385),(930,390),(905,450),(825,450)], fill='#a2a9ae')
    d.ellipse((805,340,825,362), fill='#ffc85e')
    d.ellipse((910,405,930,425), fill='#1e232a')
    d.polygon([(255,430),(140,340),(95,360),(190,510)], fill='#5a6672', outline='#303943', width=7)
    for poly in [[(300,570),(390,570),(370,870),(310,870)],[(460,580),(540,580),(550,870),(490,870)],[(610,560),(680,560),(710,865),(650,865)],[(710,530),(770,540),(820,860),(760,860)]]:
        d.polygon(poly, fill='#596674', outline='#303943', width=6)
    for x in [300,480,640,750]: d.rectangle((x,850,x+85,905), fill='#3b4652', outline='#303943', width=5)
    # Marcas arcanas sutiles, parte del diseño original.
    for x,y in [(430,420),(490,400),(550,430)]: d.polygon([(x,y),(x+18,y+35),(x-12,y+55)], fill='#78bfe7')
    out = ROOT/'CR_DireWolf'/'ref'/'side.png'; out.parent.mkdir(parents=True, exist_ok=True); im.save(out)

if __name__ == '__main__':
    guard(); house(); wolf()
    print('Referencias originales creadas en assets/')
