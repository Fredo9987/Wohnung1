"""Erzeugt src/data/apartment.json aus der Geometrie des Grundriss-Projekts (gen.py, Meter -> cm).
Aufruf: python3 scripts/convert_grundriss.py src/data/apartment.json
Hinweis: Danach wurde im Flur-Polygon der Zwischenpunkt (410, 962) ergänzt und zwei Notizen (Schlafen/Büro, Heizkörper) angehängt.
Schlaf-/Arbeitszimmer mit Versprung wie im Originalplan (Gaube 0,40 bzw. 0,70 m vor der Kniestockwand)."""
import json, sys
P, E = 'plan', 'estimated'
# Wandrechtecke (x1,y1,x2,y2) in m, Art, Höhe(cm), Quelle, Notiz
W = [
 ('w-balkon-li', (2.56,1.00,2.80,2.00),'exterior',232,P,'Balkon-Seitenwand (überdachter Teil)'),
 ('w-balkon-re', (5.80,1.00,6.04,2.00),'exterior',232,P,'Balkon-Seitenwand (überdachter Teil)'),
 ('w-wohnen-balkon', (1.80,2.00,6.04,2.24),'exterior',232,P,'Außenwand Wohnen/Balkon (Süd)'),
 ('w-wohnen-li', (1.80,2.00,2.10,6.12),'exterior',148,P,'Kniestockwand Wohnen (0,30)'),
 ('w-wohnen-re', (5.80,2.00,6.04,6.00),'exterior',232,P,'Außenwand Wohnen mit Fenster (0,24)'),
 ('w-wohnen-flur', (1.30,6.00,7.54,6.12),'interior',232,E,'Wand Wohnen / Bad / Flur / Treppe'),
 ('w-kniestock-bad', (1.30,6.12,1.40,7.45),'exterior',50,E,'Kniestock Bad'),
 ('w-bad-flur', (3.71,6.12,3.84,8.27),'interior',232,E,'Wand Bad / Flur'),
 ('w-bad-kueche', (0.76,7.36,3.71,7.45),'interior',232,E,'Wand Bad / Küche'),
 ('w-schacht', (3.44,7.45,3.71,8.15),'interior',232,E,'Schacht'),
 ('w-kueche-flur-o', (2.97,8.15,3.84,8.27),'interior',232,E,'Wand Küche / Flur (Versatz)'),
 ('w-kueche-flur', (2.97,8.15,3.09,9.78),'interior',232,E,'Wand Küche / Flur'),
 ('w-gaube-li', (0.76,7.36,1.00,12.27),'exterior',232,E,'Gaubenwand links (Küche, Schlafen) – laut Originalplan'),
 ('w-schlafen-gaubenende', (0.76,12.15,1.40,12.27),'exterior',232,E,'Versprung Schlafen (Gaubenende)'),
 ('w-kueche-schlafen', (0.76,9.78,3.96,9.95),'interior',232,E,'Wand Küche / Schlafen (inkl. Türöffnung)'),
 ('w-trenn-o', (3.96,9.62,4.10,9.95),'interior',232,E,'Trennwand (Stirn zum Flur)'),
 ('w-trenn', (3.96,9.95,4.10,13.50),'interior',232,E,'Trennwand Schlafen / Büro'),
 ('w-flur-buero', (4.10,9.62,7.54,9.80),'interior',232,E,'Wand Flur / WC / Büro (inkl. Türöffnung)'),
 ('w-kniestock-schlafen', (1.30,12.15,1.40,13.50),'exterior',50,E,'Kniestock Schlafen'),
 ('w-giebel', (1.30,13.50,6.70,13.80),'exterior',232,P,'Giebelwand (Nord)'),
 ('w-kniestock-buero', (6.60,11.58,6.70,13.50),'exterior',50,E,'Kniestock Büro'),
 ('w-buero-gaubenende', (6.60,11.58,7.54,11.70),'exterior',232,E,'Versprung Büro (Gaubenende)'),
 ('w-gaube-re', (7.30,6.00,7.54,11.70),'exterior',232,E,'Gaubenwand rechts (Treppe, WC, Büro) – laut Originalplan'),
 ('w-flur-treppe', (5.61,6.12,5.73,9.62),'interior',232,E,'Wand Flur / Treppenhaus / WC'),
 ('w-podest-wc', (5.73,8.74,7.30,8.82),'interior',232,E,'Wand Podest / WC'),
 ('w-schacht-aussen', (2.30,1.05,2.56,2.00),'exterior',232,E,'Schacht außen am Balkon'),
 ('w-gelaender-li', (2.75,0.00,2.80,1.00),'railing',100,P,'Balkongeländer'),
 ('w-gelaender-vorn', (2.75,-0.05,5.85,0.00),'railing',100,P,'Balkongeländer'),
 ('w-gelaender-re', (5.80,0.00,5.85,1.00),'railing',100,P,'Balkongeländer'),
]
c = lambda v: round(v*100, 2)
walls = []; rects = {}
for wid,(x1,y1,x2,y2),kind,h,src,note in W:
    rects[wid] = (x1,y1,x2,y2)
    if (x2-x1) >= (y2-y1):
        t=(y2-y1); yc=(y1+y2)/2; a=(x1+t/2,yc); b=(x2-t/2,yc)
    else:
        t=(x2-x1); xc=(x1+x2)/2; a=(xc,y1+t/2); b=(xc,y2-t/2)
    walls.append(dict(id=wid,a=dict(x=c(a[0]),y=c(a[1])),b=dict(x=c(b[0]),y=c(b[1])),thickness=c(t),height=h,kind=kind,source=src,note=note))
wmap = {w['id']:w for w in walls}
def off(wid, x, y):
    w = wmap[wid]; ax, ay = w['a']['x'], w['a']['y']
    return round(abs((x*100-ax) if abs(w['a']['y']-w['b']['y'])<0.01 else (y*100-ay)), 2)
def op(oid, wid, kind, x1,y1,x2,y2, height, sill, side, hinge, rooms, src=E, note=None):
    horiz = (x2-x1) > (y2-y1)
    width = c((x2-x1) if horiz else (y2-y1))
    cx, cy = (x1+x2)/2, (y1+y2)/2
    d = dict(id=oid, wallId=wid, kind=kind, offset=off(wid,cx,cy), width=width, height=height, sill=sill, swingSide=side, hinge=hinge, rooms=rooms, source=src)
    if note: d['note']=note
    return d
# Türen: horizontal: swingSide = s; vertikal: swingSide = -s ; hinge 'start' = links/oben
O = [
 op('o-balkon-fest','w-wohnen-balkon','window',3.42,2.00,4.24,2.24,213.5,0,1,'start',['wohnen'],E,'Festverglasung 0,82 der Balkontür-Anlage (bodentief)'),
 op('o-balkontuer','w-wohnen-balkon','balconyDoor',4.24,2.00,5.18,2.24,213.5,0,1,'end',['wohnen','balkon'],E,'Flügel 0,94, Anschlag rechts; Gesamtanlage ≈ 1,76 (Plan: 1,51) – nachmessen'),
 op('o-wohnen-fenster','w-wohnen-re','window',5.80,3.22,6.04,5.23,123.5,90,1,'start',['wohnen'],E,'2,01 breit; Brüstung 0,90 angenommen, Heizkörper darunter'),
 op('o-wohnen-tuer','w-wohnen-flur','door',4.42,6.00,5.305,6.12,201,0,-1,'end',['flur','wohnen'],E,'Rohbau 0,885, Abstand Ecke 2,32 ± 5 cm'),
 op('o-bad-tuer','w-bad-flur','door',3.71,6.15,3.84,6.80,201,0,-1,'start',['flur','bad']),
 op('o-kueche-tuer','w-kueche-flur','door',2.97,8.85,3.09,9.65,201,0,1,'end',['flur','kueche']),
 op('o-schlafen-tuer','w-kueche-schlafen','door',3.16,9.78,3.96,9.95,201,0,1,'end',['flur','schlafen']),
 op('o-buero-tuer','w-flur-buero','door',4.10,9.62,4.90,9.80,201,0,1,'start',['flur','buero']),
 op('o-wc-tuer','w-flur-treppe','door',5.61,8.95,5.73,9.57,201,0,-1,'end',['flur','wc']),
 op('o-eingang','w-flur-treppe','entranceDoor',5.61,7.98,5.73,8.74,201,0,1,'start',['treppenhaus','flur']),
 op('o-kueche-fenster','w-gaube-li','window',0.76,7.60,1.00,8.50,113.5,100,-1,'start',['kueche']),
 op('o-schlafen-fenster','w-gaube-li','window',0.76,11.00,1.00,11.95,123.5,90,-1,'start',['schlafen']),
 op('o-schlafen-giebel','w-giebel','window',2.65,13.50,3.70,13.80,123.5,90,-1,'start',['schlafen']),
 op('o-buero-giebel','w-giebel','window',4.20,13.50,5.25,13.80,123.5,90,-1,'start',['buero']),
 op('o-buero-fenster','w-gaube-re','window',7.30,10.20,7.54,11.40,123.5,90,1,'start',['buero']),
 op('o-wc-fenster','w-gaube-re','window',7.30,8.98,7.54,9.46,60,120,1,'start',['wc']),
 op('o-bad-dachfenster','w-kniestock-bad','roofWindow',1.30,6.35,1.40,7.05,132,98,-1,'start',['bad'],E,'Dachfenster in der Schräge (Projektion x 1,62–2,22)'),
]
def R(rid,name,typ,pts,src,h=232,furn=True,note=None):
    d=dict(id=rid,name=name,type=typ,polygon=[dict(x=c(x),y=c(y)) for x,y in pts],floorZ=0,ceilingHeight=h,furnishable=furn,source=src)
    if note: d['note']=note
    return d
rooms = [
 R('wohnen','Wohnzimmer','living',[(2.10,2.24),(5.80,2.24),(5.80,6.00),(2.10,6.00)],P,232,True,'3,70 × 3,76 laut Originalplan; Raumhöhe ≈ 2,32 aus Fotos'),
 R('balkon','Balkon','balcony',[(2.80,0.00),(5.80,0.00),(5.80,1.00),(5.80,2.00),(2.80,2.00),(2.80,1.00)],P,400,True,'3,00 × 2,00 (1,00 überdacht + 1,00 auskragend)'),
 R('bad','Badezimmer','bath',[(1.40,6.12),(3.71,6.12),(3.71,7.36),(1.40,7.36)],E),
 R('kueche','Küche','kitchen',[(1.00,7.45),(3.44,7.45),(3.44,8.15),(2.97,8.15),(2.97,9.78),(1.00,9.78)],E),
 R('flur','Flur','hall',[(3.84,6.12),(5.61,6.12),(5.61,9.62),(3.96,9.62),(3.96,9.78),(3.09,9.78),(3.09,8.27),(3.84,8.27)],E),
 R('wc','WC','wc',[(5.73,8.82),(7.30,8.82),(7.30,9.62),(5.73,9.62)],E),
 R('schlafen','Schlafzimmer','bedroom',[(1.00,9.95),(3.96,9.95),(3.96,13.50),(1.40,13.50),(1.40,12.15),(1.00,12.15)],E,232,True,'Zimmer 2; laut Originalplan mit Versprung: Gaube 2,96 breit (2,20 tief), Schrägenteil 2,56 breit (1,35 tief)'),
 R('buero','Arbeitszimmer','office',[(4.10,9.80),(7.30,9.80),(7.30,11.58),(6.60,11.58),(6.60,13.50),(4.10,13.50),(4.10,9.95)],E,232,True,'Zimmer 1; laut Originalplan mit Versprung: Gaube 3,20 breit (1,78 tief), Schrägenteil 2,50 breit (1,92 tief)'),
 R('treppenhaus','Treppenhaus / Eingang','stairwell',[(5.73,6.12),(7.30,6.12),(7.30,8.74),(5.73,8.74)],E,232,False,'Gewendelte Treppe, Gemeinschaftsfläche'),
]
def S(sid,name,rids,a,b,side,knee,extent,src,note):
    import math
    pitch = round(math.degrees(math.atan((232-knee)/extent)),1)
    return dict(id=sid,name=name,roomIds=rids,line=dict(a=dict(x=c(a[0]),y=c(a[1])),b=dict(x=c(b[0]),y=c(b[1]))),inwardSide=side,kneeHeight=knee,pitchDeg=pitch,roomHeight=232,extent=extent,source=src,note=note)
slopes = [
 S('s-wohnen','Dachschräge Wohnzimmer (links, hinter der Couch)',['wohnen'],(2.10,2.24),(2.10,6.00),-1,148,59,E,'Kniestock ≈ 1,48 m, volle Höhe 0,59 m vor der Wand (≈ 55°) – aus Fotos und Normmaßen'),
 S('s-bad','Dachschräge Bad',['bad'],(1.40,6.12),(1.40,7.36),-1,50,90,E,'Kniestock ≈ 0,50 angenommen – nachmessen'),
 S('s-schlafen','Dachschräge Schlafzimmer (Giebelseite außen)',['schlafen'],(1.40,12.15),(1.40,13.50),-1,50,100,E,'Kniestock ≈ 0,50 m, volle Höhe pessimistisch erst nach 1,00 m – aus Fotos geschätzt'),
 S('s-buero','Dachschräge Arbeitszimmer (Giebelseite außen)',['buero'],(6.60,11.58),(6.60,13.50),1,50,100,E,'Kniestock ≈ 0,50 m, volle Höhe pessimistisch erst nach 1,00 m – aus Fotos geschätzt'),
]
def F(fid,name,sym,x1,y1,x2,y2,h,rot,room,z=0,solid=True,color='#e9e6df',mat='Einbau'):
    w,d = (x2-x1,y2-y1) if rot in (0,180) else (y2-y1,x2-x1)
    return dict(id=fid,name=name,symbol=sym,x=c((x1+x2)/2),y=c((y1+y2)/2),z=z,width=c(w),depth=c(d),height=h,rotation=rot,color=color,material=mat,roomId=room,solid=solid,source=E)
fixtures = [
 F('f-kueche-zeile','Küchenzeile (Bestand)','kitchenRun',1.00,7.45,3.44,8.05,90,0,'kueche'),
 F('f-kueche-herd','Kochfeld','stove',2.15,7.50,2.75,8.00,5,0,'kueche',88,False,'#2c2f33','Glaskeramik'),
 F('f-kueche-spuele','Spüle','sink',1.18,7.55,1.68,7.95,5,0,'kueche',88,False,'#cfd4d8','Edelstahl'),
 F('f-kueche-ober','Oberschränke','wallCabinet',1.70,7.45,3.44,7.80,70,0,'kueche',145,True,'#f2f0ec','Einbau'),
 F('f-heizkoerper','Heizkörper (Nachtspeicher) ≈ 2,00 × 0,35 × 0,65','radiator',5.45,3.23,5.80,5.23,65,90,'wohnen',0,True,'#f4f3ef','Metall'),
 F('f-bad-wanne','Badewanne','bathtub',1.45,6.60,3.15,7.34,60,180,'bad',0,True,'#ffffff','Acryl'),
 F('f-bad-waschtisch','Waschtisch','washbasin',3.28,6.88,3.71,7.30,85,90,'bad',0,True,'#ffffff','Keramik'),
 F('f-wc','WC','toilet',6.80,9.04,7.30,9.40,80,90,'wc',0,True,'#ffffff','Keramik'),
 F('f-wc-becken','Handwaschbecken','washbasin',6.30,8.82,6.68,9.06,85,0,'wc',0,True,'#ffffff','Keramik'),
 F('f-treppe','Treppe (gewendelt, abwärts)','stairs',5.85,6.25,7.18,8.60,0,0,'treppenhaus',0,False,'#d9d4ca','Holz'),
]
dims = [
 dict(id='d-oben',axis='x',pos=-80,values=[180,210,580,604],source=P,note='Originalplan: 0,30 | 3,70 | 0,24'),
 dict(id='d-rechts',axis='y',pos=855,values=[0,100,200,224,600,1400],source=P,note='Originalplan: 1,00 | 1,00 | 0,24 | 3,76 | 8,00'),
 dict(id='d-unten',axis='x',pos=1440,values=[0,130,140,660,670,800],source=P,note='Originalplan: 1,30 | 0,10 | 5,20 | 0,10 | 1,30'),
 dict(id='d-links',axis='y',pos=40,values=[612,736,745,978,995,1350],source=E,note='Bad 1,24 | Küche 2,33 | Schlafen 3,55 (abgeleitet)'),
 dict(id='d-mitte',axis='x',pos=1395,values=[100,396,410,730],source=E,note='Gaube: Schlafen 2,96 | Büro 3,20 (Originalplan)'),
]
apt = dict(schema='wohnplaner.apartment',version=2,revision=7,name='Dachgeschosswohnung Stuttgart-Rohr',unit='cm',northDeg=160,
 notes=[
  'Quelle: maßstäblicher Originalplan (schräg fotografiert) + Exposé-Fotos, ausgewertet mit Perspektivkorrektur (Projekt grundriss-projekt/gen.py).',
  'Beschriftete Originalmaße (Quelle „Grundriss“): Hauptteil 8,00 × 8,00; 1,30 | 0,10 | 5,20 | 0,10 | 1,30; Wohnen 3,70 × 3,76; Wände 0,30 / 0,24; Balkon 3,00 × 2,00.',
  'Alle übrigen Maße per Pixelmessung (± 5–10 cm) oder aus Fotos/Normmaßen – als „geschätzt“ markiert.',
  'Koordinaten in cm: x nach rechts, y nach unten (Plan-oben = Süden), z nach oben. x = 0: linke Traufe des Hauptteils, y = 0: Außenkante Balkon.',
 ],
 walls=walls,openings=O,rooms=rooms,slopes=slopes,fixtures=fixtures,dimensionLines=dims)
json.dump(apt, open(sys.argv[1],'w'), indent=2, ensure_ascii=False)
