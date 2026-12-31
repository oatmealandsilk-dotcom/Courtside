import { PLACES } from '@/data/locations';
import { milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';

/*
 * Where most people play in each city the app knows, public or private, best first (Dec 31, owner: "Rrc is only first in
 * Raleigh, but everywhere else it just does a deeper dive to see where most ppl play public or private").
 * Picked by hand, since no one publishes how many play where: first the places local guides, city pages and players name as
 * busy or best, that anyone can play at; then other big ones; clubs only members or guests may play at come last, unless
 * they are where a city really plays (Raleigh Racquet Club). The page shows the first three.
 *
 * Name|lat|lng|courts. Spots are the courts database's own (OpenStreetMap); where a guide or the place's or city's own page
 * gives the number of courts, that is the number here. Leave out a place whose number or spot can't be confirmed.
 */
const BEST: Record<string, string> = {
  'Los Angeles, CA': 'Cheviot Hills Tennis Center|34.0439|-118.4067|14;Griffith Park Riverside Courts|34.1168|-118.2701|12;La Cienega Tennis Center|34.0620|-118.3768|16;Balboa Tennis Center|34.1733|-118.5021|16;Vermont Canyon Courts|34.1215|-118.2934|12;Poinsettia Park|34.0882|-118.3490|8;Burbank Tennis Center|34.1922|-118.3208|12;Westwood Park|34.0543|-118.4465|8;Echo Park|34.0688|-118.2605|6;Los Angeles Tennis Club|34.0826|-118.3302|16',
  'San Diego, CA': 'Balboa Tennis Club|32.7396|-117.1408|25;Barnes Tennis Center|32.7540|-117.2350|23;Peninsula Tennis Club|32.7551|-117.2395|12;Lake Murray Tennis Club|32.7901|-117.0494|10;San Diego Tennis & Racquet Club|32.7764|-117.1999|24;Aztec Tennis Center|32.7742|-117.0806|12;La Jolla Beach & Tennis Club|32.8525|-117.2590|13',
  'San Francisco, CA': 'Goldman Tennis Center|37.7701|-122.4589|16;Mission Dolores Park|37.7611|-122.4269|6;Alice Marble Courts|37.8015|-122.4201|4;John McLaren Park|37.7191|-122.4130|6;City College of San Francisco|37.7263|-122.4470|8;San Francisco State University|37.7256|-122.4834|14;Berkeley Tennis Club|37.8592|-122.2435|20;California Tennis Club|37.7860|-122.4376|10',
  'Palo Alto, CA': 'Rinconada Park|37.4445|-122.1414|9;Cuesta Park|37.3714|-122.0825|12;Mitchell Park|37.4196|-122.1168|6;Rengstorff Park|37.3989|-122.0967|8;Cupertino Sports Center|37.3236|-122.0427|18;Sunnyvale Tennis Center|37.3659|-122.0377|13;Stanford Taube Tennis Center|37.4305|-122.1623|17',
  'Indian Wells, CA': 'Indian Wells Tennis Garden|33.7227|-116.3052|30;Palm Desert Civic Center Park|33.7334|-116.3803|6;Fritz Burns Park|33.6718|-116.3022|6;La Quinta Resort|33.6883|-116.3148|21;Desert Springs|33.7561|-116.3582|17;Rancho Las Palmas|33.7414|-116.4012|20;Ruth Hardy Park|33.8355|-116.5406|8;Mission Hills Country Club|33.7988|-116.4289|27',
  'Sacramento, CA': 'McKinley Park|38.5772|-121.4602|8;Rio del Oro Sports Club|38.5708|-121.4070|26;North Natomas Regional Park|38.6566|-121.5155|8;Sacramento State|38.5608|-121.4267|10;American River College|38.6479|-121.3459|12',
  'Phoenix, AZ': 'Phoenix Tennis Center|33.5306|-112.1051|25;Kiwanis Park|33.3657|-111.9350|17;Indian School Park|33.4994|-111.9072|13;Rose Mofford Sports Complex|33.5764|-112.1105|8;Encanto Park|33.4727|-112.0909|8;Paradise Valley Country Club|33.5359|-111.9733|10',
  'Las Vegas, NV': 'Darling Tennis Center|36.1799|-115.2768|23;Lorenzi Park|36.1806|-115.1823|10;Sunset Park|36.0710|-115.1167|8;Whitney Mesa|36.0745|-115.0573|13;Bob Baskin Park|36.1508|-115.1808|4;UNLV|36.1086|-115.1475|12;Red Rock Country Club|36.1493|-115.3484|9',
  'Seattle, WA': 'Amy Yee Tennis Center|47.5853|-122.2969|16;Lower Woodland Park|47.6694|-122.3433|10;Green Lake Park|47.6815|-122.3284|5;Jefferson Park|47.5704|-122.3083|4;Volunteer Park|47.6318|-122.3178|4;Solstice Park|47.5365|-122.3917|6;Seattle Tennis Club|47.6277|-122.2801|13;University of Washington|47.6529|-122.3012|7',
  'Portland, OR': 'Portland Tennis Center|45.5262|-122.6530|8;Grant Park|45.5399|-122.6294|6;Washington Park|45.5194|-122.7065|6;Gabriel Park|45.4738|-122.7211|6;Tualatin Hills Tennis Center|45.5186|-122.8370|15',
  'Denver, CO': 'Gates Tennis Center|39.7138|-104.9486|18;Washington Park|39.6936|-104.9707|8;City Park|39.7493|-104.9573|14;Congress Park|39.7305|-104.9553|8;Berkeley Park|39.7808|-105.0461|10;Arapahoe Tennis Club|39.6364|-104.9310|12;Utah Park|39.6837|-104.8456|10;Apex Tennis Center|39.8141|-105.1136|9',
  'Salt Lake City, UT': 'Liberty Park Tennis Center|40.7459|-111.8757|12;11th Avenue Park|40.7836|-111.8629|6;Cottonwood Country Club|40.6508|-111.8419|11',
  'Austin, TX': 'South Austin Tennis Center|30.2415|-97.7675|12;Caswell Tennis Center|30.2879|-97.7522|8;Pharr Tennis Center|30.2971|-97.7096|10;Austin Tennis Center|30.3130|-97.6384|10;Austin High Tennis Center|30.2746|-97.7689|8;Whitaker Courts (UT)|30.3152|-97.7266|35;Texas Tennis Center|30.2813|-97.7267|12;Westwood Country Club|30.3137|-97.7730|17',
  'Dallas, TX': 'Samuell Grand Tennis Center|32.7977|-96.7404|20;Fretz Tennis Center|32.9483|-96.7830|15;Cole Park|32.8126|-96.7937|8;L.B. Houston Tennis Center|32.8890|-96.9208|16;Kiest Tennis Center|32.7138|-96.8531|16;Brookhaven Country Club|32.9331|-96.8630|24;Royal Oaks Country Club|32.8881|-96.7580|13',
  'Houston, TX': 'Memorial Park Tennis Center|29.7764|-95.4362|18;Lee LeClear Tennis Center|29.6788|-95.5300|26;Homer Ford Tennis Center|29.7086|-95.3400|16;George R. Brown Tennis Center|29.7184|-95.4078|14;Houston Racquet Club|29.7633|-95.4983|34;River Oaks Country Club|29.7533|-95.4232|17',
  'San Antonio, TX': 'McFarlin Tennis Center|29.4482|-98.5006|22;Fairchild Park|29.4232|-98.4686|14;Blossom Tennis Center|29.5494|-98.4653|18;Alamo Heights Tennis Center|29.5260|-98.4861|12;San Antonio Country Club|29.4667|-98.4587|13',
  'Chicago, IL': 'Waveland Park|41.9514|-87.6432|20;Maggie Daley Park|41.8839|-87.6160|6;Diversey Tennis Center|41.9341|-87.6330|10;XS Tennis Village|41.7985|-87.6272|27;McGuane Park|41.8413|-87.6470|5;Grant Park|41.8710|-87.6214|6;Humboldt Park|41.9059|-87.6974|4;Midtown Athletic Club|41.9262|-87.6783|16;Jackson Park|41.7863|-87.5790|8;Rainbow Beach Park|41.7570|-87.5510|12;Calumet Park|41.7164|-87.5301|16',
  'Minneapolis, MN': 'Baseline Tennis Center|44.9794|-93.2306|12;Reed-Sweatt Family Tennis Center|44.9300|-93.2767|11;Lake Hiawatha Park|44.9248|-93.2341|5;Kenwood Park|44.9647|-93.3043|6;Loring Park|44.9709|-93.2847|4;Aquila Park|44.9453|-93.3851|8',
  'Detroit, MI': 'Palmer Park|42.4228|-83.1100|9;Belle Isle|42.3396|-82.9816|9;Clark Park|42.3169|-83.0924|8;Wayne State University|42.3557|-83.0763|7;Elworthy Field|42.3929|-82.9161|12;Stoepel Park|42.3950|-83.2359|11',
  'Cincinnati, OH': 'Lunken Playfield|39.1160|-84.4109|16;Withrow Courts|39.1444|-84.4514|8;Losantiville Recreation Area|39.1285|-84.5008|7;Mt. Echo Park|39.0956|-84.5686|6;Queen City Racquet Club|39.2774|-84.4454|7;Mariemont Racquet Club|39.1474|-84.3784|7;Cincinnati Country Club|39.1291|-84.4539|9',
  'Columbus, OH': 'Whetstone Park|40.0413|-83.0217|11;Wolfe Park|39.9670|-82.9488|8;Goodale Park|39.9760|-83.0083|6;Northam Park|40.0137|-83.0633|9;Swim & Racquet Club|40.0301|-83.0472|16;Ohio State University|40.0140|-83.0240|10;Scioto Country Club|40.0008|-83.0755|15',
  'Nashville, TN': 'Centennial Sportsplex|36.1512|-86.8095|16;Hadley Park|36.1669|-86.8237|10;Richland Park|36.1516|-86.8432|4;Lipscomb University|36.1023|-86.8000|8;Belle Meade|36.0932|-86.8584|10',
  'Atlanta, GA': 'Bitsy Grant Tennis Center|33.8139|-84.4061|23;Piedmont Park|33.7875|-84.3739|12;Chastain Park Tennis Center|33.8730|-84.3952|9;Blackburn Tennis Center|33.8970|-84.3272|18;Sandy Springs Tennis Center|33.9384|-84.3715|24;DeKalb Tennis Center|33.8071|-84.3051|17;Washington Park|33.7580|-84.4243|8;Cherokee Town & Country Club|33.8455|-84.3896|16;Druid Hills Golf Club|33.7754|-84.3326|11',
  'Charlotte, NC': 'Freedom Park|35.1950|-80.8410|10;Park Road Park|35.1474|-80.8488|12;Olde Providence Racquet Club|35.1233|-80.7920|36;Jeff Adams Tennis Center|35.1722|-80.9033|13;Halton-Wagner Tennis Complex|35.3073|-80.7374|12;Charlotte Country Club|35.2309|-80.7939|14;Myers Park Country Club|35.1761|-80.8285|13',
  'Raleigh, NC': 'Raleigh Racquet Club|35.8585|-78.6125|30;Millbrook Exchange Park|35.8727|-78.6211|23;Optimist Park|35.8596|-78.6436|8;Cary Tennis Park|35.8045|-78.8628|32;Biltmore Hills Park|35.7472|-78.6272|8;Lions Park|35.7962|-78.6143|8;North Hills Club|35.8474|-78.6500|22;Seven Oaks Swim & Racquet Club|35.8923|-78.6809|20;Carolina Country Club|35.8171|-78.6540|12;NC State University|35.7834|-78.6735|12',
  'Miami, FL': 'Flamingo Park Tennis Center|25.7828|-80.1368|17;Crandon Park Tennis Center|25.7097|-80.1602|27;Salvadore Park Tennis Center|25.7474|-80.2779|13;North Shore Tennis Center|25.8579|-80.1230|12;Morningside Park|25.8265|-80.1814|9;Tropical Park|25.7290|-80.3253|12;Biltmore Tennis Center|25.7407|-80.2770|10;Moore Park|25.8105|-80.2085|12;Royal Palm Tennis Club|25.6803|-80.3101|21',
  'Orlando, FL': 'USTA National Campus|28.4004|-81.2810|100;Orlando Tennis Centre|28.5683|-81.4108|17;Fort Gatlin Tennis|28.5076|-81.3540|10;Azalea Lane Tennis Center|28.5882|-81.3593|16;Sanlando Park|28.6776|-81.3969|27;Red Bug Lake Park|28.6486|-81.2887|17',
  'Tampa, FL': 'HCC Tennis Center|27.9777|-82.5078|35;Sandra Freedman Tennis Complex|27.9335|-82.4554|8;Calvin Dickson Tennis Complex|27.9326|-82.5114|8;Riverfront Park|27.9529|-82.4681|6;University of South Florida|28.0620|-82.4075|10;Harbour Island Athletic Club|27.9369|-82.4515|15',
  'Delray Beach, FL': 'Delray Beach Tennis Center|26.4626|-80.0753|20;Patch Reef Park|26.3894|-80.1266|19;Boynton Beach Tennis Center|26.4965|-80.0909|21;Hunters Run|26.4918|-80.1009|20',
  'Washington, DC': 'Rock Creek Park Tennis Center|38.9540|-77.0376|25;East Potomac Tennis Center|38.8786|-77.0310|24;Banneker Recreation Center|38.9226|-77.0239|8;Turkey Thicket|38.9389|-76.9920|6;Southeast Tennis & Learning Center|38.8382|-76.9956|8;JTCC College Park|38.9775|-76.9223|17;Chevy Chase Club|38.9764|-77.0801|17;Army Navy Country Club|38.8580|-77.0796|14',
  'Philadelphia, PA': 'FDR Park|39.9043|-75.1757|10;Chamounix Tennis Courts|39.9992|-75.2017|12;Penn Park|39.9493|-75.1876|12;Legacy Youth Tennis|40.0126|-75.2031|14;Parkside Tennis Courts|39.9840|-75.2264|9;Fairmount Park|39.9909|-75.1879|10;Hunting Park|40.0149|-75.1418|6;Germantown Cricket Club|40.0222|-75.1751|16',
  'Pittsburgh, PA': 'Schenley Park|40.4325|-79.9421|14;Highland Park|40.4743|-79.9106|9;Frick Park Clay Courts|40.4374|-79.8975|6;Mt. Lebanon Tennis Center|40.3760|-80.0554|15;Fox Chapel Racquet Club|40.5109|-79.8924|9',
  'New York, NY': 'Central Park Tennis Center|40.7899|-73.9621|30;Riverside Clay Tennis|40.7969|-73.9770|10;USTA National Tennis Center|40.7489|-73.8469|31;McCarren Park|40.7217|-73.9546|7;Cary Leeds Tennis Center|40.8399|-73.8948|22;Mill Pond Park|40.8234|-73.9316|16;Randall’s Island Tennis|40.7927|-73.9186|26;Astoria Park|40.7756|-73.9244|14;Cunningham Park|40.7298|-73.7727|20;Highland Park|40.6840|-73.8876|18;West Side Tennis Club|40.7197|-73.8484|38',
  'Brooklyn, NY': 'Prospect Park Tennis Center|40.6513|-73.9702|11;Fort Greene Park|40.6906|-73.9755|6;McCarren Park|40.7217|-73.9546|7;Lincoln Terrace Park|40.6668|-73.9252|11;Highland Park|40.6840|-73.8876|18;Jackie Robinson Park|40.6803|-73.9280|4;USTA National Tennis Center|40.7489|-73.8469|31',
  'Boston, MA': 'Carter Playground|42.3396|-71.0843|5;Sportsmen’s Tennis Center|42.2921|-71.0880|14;Amory Park|42.3453|-71.1128|6;MIT|42.3569|-71.0969|12;Waldstein Playground|42.3362|-71.1437|8;Harvard Beren Tennis Center|42.3695|-71.1289|18;Longwood Cricket Club|42.3252|-71.1655|44',
  'Newport, RI': 'International Tennis Hall of Fame|41.4828|-71.3083|20;Freebody Park|41.4820|-71.3067|8;Jamestown Golf Course|41.5026|-71.3697|9',
  'Honolulu, HI': 'Ala Moana Beach Park|21.2908|-157.8510|10;Diamond Head Tennis Center|21.2631|-157.8179|11;Kapiolani Park|21.2665|-157.8208|4;Manoa Valley Park|21.3150|-157.8096|11;Keehi Lagoon|21.3310|-157.9010|8;Central Oahu Regional Park|21.4155|-158.0092|20;Kailua Racquet Club|21.4030|-157.7514|9',
  'Anchorage, AK': 'West Anchorage High School|61.1992|-149.9193|6;East Anchorage High School|61.2010|-149.8019|6',
  'San Juan, PR': 'Parque Central|18.4405|-66.0779|20;Honda Tennis Center|18.3832|-66.1540|16;Parque Barbosa|18.4517|-66.0479|4',
  'Toronto, ON': 'High Park|43.6510|-79.4595|10;Trinity Bellwoods Park|43.6465|-79.4124|8;Ramsden Park|43.6765|-79.3944|12;Sir Winston Churchill Park|43.6837|-79.4087|10;Riverdale Park East|43.6720|-79.3558|7;Kew Gardens|43.6663|-79.2999|10',
  'Montreal, QC': 'IGA Stadium at Parc Jarry|45.5335|-73.6288|25;Parc La Fontaine|45.5276|-73.5668|14;Parc Martin-Luther-King|45.5060|-73.6308|10;Parc Somerled|45.4744|-73.6353|11;Parc Louis-Riel|45.5807|-73.5535|12',
  'Vancouver, BC': 'Stanley Park|49.2922|-123.1455|18;Queen Elizabeth Park|49.2380|-123.1127|16;Kitsilano Beach Park|49.2738|-123.1534|11;Memorial West Park|49.2439|-123.1877|6;Jericho Tennis Club|49.2722|-123.1891|12;Vancouver Lawn Tennis Club|49.2578|-123.1426|15;Hollyburn Country Club|49.3426|-123.1431|13',
  'Mexico City, MX': 'Villa Olímpica|19.2994|-99.1893|9;Magdalena Mixhuca|19.4028|-99.0926|6;Deportivo 18 de Marzo|19.4834|-99.1253|5;Centro Deportivo Chapultepec|19.4276|-99.1800|5;Club Asturiano|19.3172|-99.1445|9;Junior Club|19.4049|-99.1727|13',
  'London, UK': 'Regent’s Park|51.5258|-0.1526|12;Battersea Park|51.4817|-0.1528|19;Islington Tennis Centre|51.5457|-0.1225|8;Clapham Common|51.4542|-0.1508|8;Clissold Park|51.5623|-0.0858|10;Parliament Hill|51.5602|-0.1500|10;Hyde Park|51.5032|-0.1728|7;Highbury Fields|51.5512|-0.0990|8;Burgess Park|51.4815|-0.0927|8;Wimbledon Park|51.4362|-0.2029|19;The Queen’s Club|51.4876|-0.2112|38',
  'Wimbledon, UK': 'Wimbledon Park|51.4362|-0.2029|19;Cottenham Park|51.4142|-0.2371|6;Tooting Common|51.4333|-0.1460|6;Battersea Park|51.4817|-0.1528|19;Bank of England Sports Ground|51.4612|-0.2540|39;All England Club|51.4332|-0.2143|25',
  'Manchester, UK': 'The Northern Tennis Club|53.4231|-2.2369|14;Wythenshawe Park|53.4047|-2.2814|10;Alexandra Park|53.4515|-2.2471|4;Fletcher Moss Gardens|53.4098|-2.2298|4;Brooklands Sports Club|53.4137|-2.3154|10;Bowdon Lawn Tennis Club|53.3804|-2.3654|12',
  'Dublin, IE': 'Herbert Park|53.3283|-6.2357|10;St Anne’s Park|53.3743|-6.1815|13;Albert College Park|53.3840|-6.2609|7;Bushy Park|53.3031|-6.2890|9;Lansdowne Tennis Club|53.3370|-6.2252|11;Fitzwilliam Lawn Tennis Club|53.3280|-6.2491|10;Mount Pleasant Tennis Club|53.3275|-6.2598|11;Elm Park|53.3149|-6.2187|12',
  'Paris, FR': 'Jardin du Luxembourg|48.8473|2.3343|6;La Faluère|48.8333|2.4399|21;Centre Sportif Élisabeth|48.8203|2.3282|5;Tennis Atlantique|48.8401|2.3183|5;Léo Lagrange|48.8314|2.4005|6;Île de Puteaux|48.8743|2.2413|24;Tennis Club de Paris|48.8353|2.2608|13;La Croix-Catelan|48.8646|2.2572|44',
  'Lyon, FR': 'Tennis Club de Gerland|45.7206|4.8281|10;Stade Henri Cochet|45.7934|4.8372|10;Tennis Club de Lyon|45.7808|4.8608|23;Tennis Club La Pape|45.8056|4.8983|17;Tennis Club Municipal du 5e|45.7584|4.7910|11;All In Country Club|45.7625|4.9764|12',
  'Madrid, ES': 'Casa de Campo Tennis|40.4213|-3.7350|15;Caja Mágica|40.3701|-3.6855|20;Santa Ana (Madrid Federation)|40.4972|-3.6979|24;Canal de Isabel II|40.4402|-3.7052|7;Puerta de Hierro Sports Park|40.4611|-3.7473|6;La Elipa|40.4160|-3.6526|10;Somontes|40.4839|-3.7540|36;Club de Campo|40.4433|-3.7455|22',
  'Barcelona, ES': 'Vall d’Hebron Tennis Center|41.4289|2.1470|17;Tennis Pompeia|41.3676|2.1457|6;Vall Parc|41.4232|2.1353|13;Can Caralleu|41.4008|2.1110|4;David Lloyd Turó|41.3824|2.1084|23;Sánchez-Casal Academy|41.3154|2.0641|13;Real Club de Tenis Barcelona|41.3935|2.1174|22;Real Club de Polo|41.3793|2.1139|27',
  'Lisbon, PT': 'Jamor National Tennis Center|38.7079|-9.2535|14;Lisboa Racket Center|38.7585|-9.1340|8;Monsanto Tennis Center|38.7173|-9.1822|7;University Stadium|38.7529|-9.1633|7;Clube de Ténis do Estoril|38.7155|-9.3921|16',
  'Rome, IT': 'Foro Italico|41.9294|12.4562|16;Tennis Club Garden|41.8442|12.5728|14;Due Ponti Sporting Club|41.9593|12.4796|19;Tennis Club Parioli|41.9374|12.5054|21',
  'Milan, IT': 'Centro Sportivo Saini|45.4693|9.2647|7;Quanta Sport Village|45.5161|9.1619|13;Tennis Club Lombardo|45.4649|9.2255|10;Tennis Club Ambrosiano|45.4924|9.2431|18;Aspria Harbour Club|45.4809|9.1040|15;Tennis Club Milano Bonacossa|45.4913|9.1554|14',
  'Berlin, DE': 'Tennisclub Wilmersdorf|52.4827|13.2976|20;Preussenpark|52.4321|13.3559|8;LTTC Rot-Weiss|52.4850|13.2590|17;TC 1899 Blau-Weiss|52.4758|13.2721|19;Grunewald Tennisclub|52.4835|13.2902|13;TC Grün-Gold|52.4791|13.3805|9',
  'Munich, DE': 'Olympiapark|48.1723|11.5426|14;Tennis Company|48.1638|11.6460|15;Cosima Tennis|48.1757|11.6355|7;PSV München|48.1694|11.5044|15;TC Großhesselohe|48.0722|11.5377|16;MTTC Iphitos|48.1851|11.6144|16',
  'Hamburg, DE': 'Sportpark Öjendorf|53.5483|10.1406|20;THC Horn-Hamm|53.5972|10.0298|17;Marienthaler THC|53.5591|10.0892|15;Klipper THC|53.6335|10.0739|12;Am Rothenbaum|53.5735|9.9903|13',
  'Amsterdam, NL': 'Amstelpark|52.3312|4.8530|20;Tenniseiland|52.3400|4.8508|27;Festina|52.3592|4.8676|18;Tie Breakers|52.3587|4.9536|16;Joy Jaagpad|52.3388|4.8449|15',
  'Brussels, BE': 'Primerose|50.8918|4.3398|15;Vert Chasseur|50.8040|4.3748|13;Parc de Woluwe|50.8309|4.4274|9;Forest Domaine|50.8112|4.3284|11;Royal Léopold Club|50.8071|4.3519|8',
  'Zurich, CH': 'Frauental and Uetliberg|47.3536|8.5067|24;Hardhof|47.3964|8.4989|13;Lengg|47.3506|8.5718|9;Fluntern|47.3834|8.5754|14;Fronwald|47.4200|8.5122|6;Mythenquai|47.3528|8.5337|12;Grasshopper Club|47.3572|8.5625|10',
  'Geneva, CH': 'Bout-du-Monde|46.1819|6.1548|12;Centre Sportif de Vessy|46.1830|6.1696|10;Tennis Club des Eaux-Vives|46.2078|6.1709|20',
  'Vienna, AT': 'Post SV Wien|48.2239|16.3269|44;Tenniszentrum Arsenal|48.1826|16.3873|23;Sportcenter Donaucity|48.2389|16.4209|26;Marswiese|48.2390|16.2781|19;Wiener Athletiksport Club|48.2086|16.4011|24;Colony Club|48.1997|16.2590|16',
  'Stockholm, SE': 'Kungliga Tennishallen|59.3500|18.0946|5;Haga Tennis|59.3536|18.0419|8;SALK Tennis Park|59.3422|17.9428|5',
  'Copenhagen, DK': 'KB Tennis|55.6720|12.5295|11;B.93|55.7031|12.5752|13;Kløvermarken|55.6703|12.6056|14;Hellerup Idrætsklub|55.7445|12.5673|10',
  'Athens, GR': 'Olympic Tennis Center|38.0407|23.7902|16;Athens Lawn Tennis Club|37.9689|23.7348|12;Filothei Tennis Club|38.0275|23.7819|5',
  'Istanbul, TR': 'TTF Istanbul Tennis Center|41.1171|29.0374|11;ENKA Sports Club|41.1119|29.0364|9;Yeşilyurt Sports Club|40.9636|28.8427|8',
  'Dubai, AE': 'Dubai Duty Free Tennis Stadium|25.2419|55.3422|10;Dubai Creek|25.2429|55.3348|3;Zabeel Sports Club|25.2121|55.2927|4;India Club|25.2398|55.3141|4',
  'Doha, QA': 'Khalifa Tennis Complex|25.3130|51.5153|16;Doha College|25.2607|51.4830|4',
  'Mumbai, IN': 'MSLTA Tennis Center|18.9232|72.8286|7;Cricket Club of India|18.9317|72.8259|7;Willingdon Sports Club|18.9761|72.8152|6;Bombay Gymkhana|18.9369|72.8312|6;Khar Gymkhana|19.0707|72.8314|4',
  'Delhi, IN': 'Siri Fort Sports Complex|28.5528|77.2174|19;R.K. Khanna Tennis Stadium|28.5587|77.1879|10;DDA Saket Sports Complex|28.5259|77.2133|4;Yamuna Sports Complex|28.6646|77.3142|10;Punjabi Bagh Club|28.6664|77.1307|10',
  'Bangalore, IN': 'TAMS Tennis Academy|12.9548|77.7284|12;Bangalore Club|12.9663|77.5970|6',
  'Singapore, SG': 'Kallang Tennis Hub|1.3019|103.8783|10;NUS|1.2990|103.7775|19;Yio Chu Kang Sports Complex|1.3818|103.8456|8;Singapore Recreation Club|1.2937|103.8529|6',
  'Hong Kong, HK': 'Victoria Park Tennis Centre|22.2828|114.1895|14;Hong Kong Tennis Centre|22.2601|114.1926|19;Kowloon Tsai Park|22.3344|114.1843|10;Quarry Bay Park|22.2884|114.2159|8;Shek Kip Mei Park|22.3382|114.1702|8;Aberdeen Tennis Centre|22.2472|114.1602|8;Ladies’ Recreation Club|22.2747|114.1538|11',
  'Shanghai, CN': 'Qizhong Forest Sports City|31.0413|121.3523|24;Shanghai University|31.3205|121.3832|14',
  'Beijing, CN': 'National Tennis Center|40.0196|116.3732|22;Olympic Sports Center|39.9854|116.3993|12;Guangcai Stadium|39.8496|116.4054|11;Chaoyang Sports Center|39.9430|116.5229|9',
  'Tokyo, JP': 'Ariake Tennis Park|35.6340|139.7868|49;Hibiya Park|35.6753|139.7564|5;Kiba Park|35.6774|139.8077|6;Inokashira Park|35.6977|139.5705|8;Meiji Jingu Gaien|35.6740|139.7188|28;Koganei Park|35.7151|139.5275|16;Taisho Central Mejiro|35.7162|139.7081|14;Tokyo Lawn Tennis Club|35.6525|139.7275|14',
  'Osaka, JP': 'ITC Utsubo Tennis Center|34.6843|135.4909|9;Nagai Park|34.6139|135.5151|8;Banpaku Tennis Garden|34.8141|135.5196|32',
  'Seoul, KR': 'Olympic Park Tennis Center|37.5150|127.1289|5;Ichon Hangang Park|37.5157|126.9853|9;Gwangnaru Tennis Courts|37.5499|127.1218|10;Mangwon Hangang Park|37.5525|126.8991|6',
  'Sydney, AU': 'Centennial Parklands|-33.8965|151.2235|11;Prince Alfred Park|-33.8879|151.2040|5;Cooper Park|-33.8867|151.2513|8;Rushcutters Bay Park|-33.8740|151.2284|5;Sydney Olympic Park Tennis|-33.8551|151.0719|14;White City|-33.8792|151.2314|16;Heffron Park|-33.9501|151.2330|13;Tennis World North Ryde|-33.7945|151.1339|14',
  'Melbourne, AU': 'Melbourne Park|-37.8199|144.9774|35;Albert Reserve|-37.8446|144.9773|9;Fawkner Park|-37.8380|144.9794|6;Royal Park Tennis Club|-37.7788|144.9583|14;Powlett Reserve|-37.8113|144.9880|5;Carlton Gardens|-37.8023|144.9734|4;Kooyong Lawn Tennis Club|-37.8386|145.0296|44;Royal South Yarra Tennis Club|-37.8355|145.0062|24',
  'Brisbane, AU': 'Queensland Tennis Centre|-27.5255|153.0069|23;University of Queensland|-27.4938|153.0152|21;Frew Park|-27.4698|153.0008|7;Morningside Tennis Centre|-27.4615|153.0790|12',
  'Perth, AU': 'Robertson Park|-31.9403|115.8572|6;South Perth Lawn Tennis Club|-31.9993|115.8739|22;Higgins Park|-31.9989|115.9029|16;Wembley Downs Tennis Club|-31.9212|115.7762|19;Claremont Lawn Tennis Club|-31.9797|115.7807|16;Rosalie Park Tennis Club|-31.9616|115.8169|11;Applecross Tennis Club|-32.0069|115.8369|14',
  'Auckland, NZ': 'ASB Tennis Centre|-36.8540|174.7733|9;Nicholson Park|-36.8834|174.7651|12;Albany Tennis Park|-36.7234|174.7007|15;Forrest Hill Tennis Centre|-36.7721|174.7446|21;Manukau Sports Bowl|-36.9807|174.8843|7;Remuera Rackets Club|-36.8760|174.7817|11',
  'Johannesburg, ZA': 'Marks Park|-26.1642|28.0031|10;Zoo Lake|-26.1568|28.0319|6;Ellis Park|-26.1955|28.0644|12;Randburg Tennis|-26.1098|28.0061|6;Wanderers Club|-26.1343|28.0549|12;Bryanston Country Club|-26.0634|28.0095|9',
  'Cape Town, ZA': 'Green Point Park|-33.9063|18.4008|15;UCT Tennis Club|-33.9569|18.4586|10;Pinelands Tennis Club|-33.9410|18.4994|8;Milnerton Tennis Club|-33.8847|18.4925|8;Kelvin Grove Club|-33.9714|18.4702|11',
  'São Paulo, BR': 'Parque Villa-Lobos|-23.5468|-46.7188|11;CERET|-23.5592|-46.5541|6;Clube Esperia|-23.5167|-46.6334|10;Esporte Clube Pinheiros|-23.5788|-46.6876|21;Club Athletico Paulistano|-23.5675|-46.6689|11;São Paulo Athletic Club|-23.5507|-46.6516|12',
  'Rio de Janeiro, BR': 'Tijuca Tênis Clube|-22.9280|-43.2346|9;Aterro do Flamengo|-22.9333|-43.1730|2;Paissandu Atlético Clube|-22.9809|-43.2169|13;Clube de Regatas do Flamengo|-22.9777|-43.2198|8;Olympic Tennis Center|-22.9760|-43.3960|12;Marina Barra Clube|-23.0048|-43.3069|14;Rio Sport|-22.9865|-43.3675|4;Jockey Club Brasileiro|-22.9739|-43.2190|14',
  'Buenos Aires, AR': 'Parque Sarmiento|-34.5588|-58.4955|12;Parque Norte|-34.5452|-58.4376|16;Parque Roca|-34.6784|-58.4441|8;Club Ciudad de Buenos Aires|-34.5430|-58.4605|31;Gimnasia y Esgrima|-34.5608|-58.4240|25;Buenos Aires Lawn Tennis Club|-34.5622|-58.4324|20;Tenis Club Argentino|-34.5684|-58.4140|22',
  'Santiago, CL': 'Estadio Nacional|-33.4624|-70.6130|14;Parque O’Higgins|-33.4667|-70.6618|8;Parque La Reina|-33.4382|-70.5545|11;Santiago Lawn Tennis Club|-33.4589|-70.6585|12;Club de Tenis El Alba|-33.4051|-70.5368|16;Prince of Wales Country Club|-33.4358|-70.5706|16;Club Manquehue|-33.3938|-70.5756|21;Stade Français|-33.4198|-70.5951|13',
  'Bogotá, CO': 'Parque Nacional|4.6258|-74.0643|8;El Salitre|4.6647|-74.0973|8;El Tunal|4.5750|-74.1309|6;Compensar Avenida 68|4.6617|-74.1014|12;Academia Colombiana de Tenis|4.7651|-74.0593|11;Club El Rancho|4.7747|-74.0463|29;Club Los Lagartos|4.7043|-74.0853|12;El Carmel Club|4.7404|-74.0498|13;Club Los Arrayanes|4.7897|-74.0741|26',
};

export interface BestCourt { id: string; name: string; lat: number; lng: number; count: number }

/** A town this near a city's middle is that city; further out it is a town of its own. */
const SAME_CITY_MILES = 4;
/** Round a town of its own, the listed places this near are still its places. */
const NEAR_TOWN_MILES = 6;

const read = (city: string): BestCourt[] => (BEST[city] ?? '').split(';').filter(Boolean).map((row) => {
  const [name, lat, lng, count] = row.split('|');
  return { id: `best:${name}`, name, lat: Number(lat), lng: Number(lng), count: Number(count) };
});

/** By its name, a club: nobody can say from the map alone whether a town plays there. */
const CLUB = /\b(club|gymkhana)\b/i;
/** Often a town's biggest, yet not where most of it plays: country clubs, schools, hotels and homes. Not "Indian School Park". */
const FEW_PLAY = /^(?!.*\bpark\b).*\b(country|golf|yacht|school|college|university|apartments?|condominiums?|condos?|hotel|resort|estates|hoa)\b/i;
/** How much a place counts for in a town no one picked for: its courts, a third of them for a club, a sixth where few play. */
export const drawOf = (p: { name: string; count: number }) => p.count / (FEW_PLAY.test(p.name) ? 6 : CLUB.test(p.name) ? 3 : 1);

/**
 * The listed places for a town: a city's own list, best first, or whichever of any city's are near it, the higher on its
 * city's list the earlier; its clubs there are weighed with the town's own courts (drawOf), not put first.
 */
export function bestCourts(at: LatLng): BestCourt[] {
  const near = PLACES.map((p) => ({ p, miles: milesBetween(at, p) })).sort((a, b) => a.miles - b.miles);
  if (near[0].miles <= SAME_CITY_MILES) return read(near[0].p.name);
  const seen = new Set<string>();
  return near.filter((n) => n.miles < 40).flatMap((n) => read(n.p.name).map((c, rank) => ({ c, rank }))).filter(({ c }) => !seen.has(c.id) && seen.add(c.id) && milesBetween(at, c) <= NEAR_TOWN_MILES && drawOf(c) === c.count).sort((a, b) => a.rank - b.rank || b.c.count - a.c.count).map(({ c }) => c);
}
