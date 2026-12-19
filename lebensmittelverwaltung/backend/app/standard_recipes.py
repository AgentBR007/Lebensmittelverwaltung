"""Startsammlung klassischer Cocktails – eigene Formulierung, frei verwendbar.

Jede Zutat: (Sorte, Menge, Einheit, Hinweis, optional). Menge/Einheit dürfen
None sein ("auffüllen"). Die Sorte ist der Begriff, mit dem Produkte im Bestand
verknüpft werden (Produktfeld "Sorte")."""

R = dict  # nur zur Lesbarkeit

STANDARD_RECIPES: list[dict] = [
    R(name="Mojito", glass="Longdrinkglas", ingredients=[
        ("Weißer Rum", 5, "cl", None, False),
        ("Limette", 0.5, "Stk", "in Spalten", False),
        ("Rohrzucker", 2, "TL", None, False),
        ("Minze", 10, "Blatt", None, False),
        ("Sodawasser", None, None, "zum Auffüllen", False),
        ("Crushed Ice", None, None, None, False),
    ], instructions="Limettenspalten mit Zucker im Glas andrücken, Minzblätter dazugeben und leicht anquetschen. "
                    "Glas mit Crushed Ice füllen, Rum dazugießen, mit Soda auffüllen und kurz umrühren."),
    R(name="Caipirinha", glass="Tumbler", ingredients=[
        ("Cachaça", 5, "cl", None, False),
        ("Limette", 1, "Stk", "geachtelt", False),
        ("Rohrzucker", 2, "TL", None, False),
        ("Crushed Ice", None, None, None, False),
    ], instructions="Limettenstücke mit dem Zucker im Glas kräftig zerstoßen. Mit Crushed Ice auffüllen, "
                    "Cachaça darübergießen und umrühren."),
    R(name="Gin Tonic", glass="Ballonglas", ingredients=[
        ("Gin", 4, "cl", None, False),
        ("Tonic Water", 12, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
        ("Limette", 1, "Scheibe", "oder Gurke", True),
    ], instructions="Glas mit Eis füllen, Gin dazugeben und mit kaltem Tonic aufgießen. Einmal sanft umrühren "
                    "und garnieren."),
    R(name="Aperol Spritz", glass="Weinglas", ingredients=[
        ("Prosecco", 9, "cl", "oder Sekt", False),
        ("Aperol", 6, "cl", None, False),
        ("Sodawasser", 3, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
        ("Orange", 1, "Scheibe", None, True),
    ], instructions="Weinglas mit Eis füllen, erst Prosecco, dann Aperol und zuletzt einen Schuss Soda "
                    "hineingeben. Mit einer Orangenscheibe servieren."),
    R(name="Hugo", glass="Weinglas", ingredients=[
        ("Prosecco", 10, "cl", "oder Sekt", False),
        ("Holunderblütensirup", 2, "cl", None, False),
        ("Sodawasser", 5, "cl", None, False),
        ("Minze", 3, "Blatt", None, False),
        ("Eiswürfel", None, None, None, False),
        ("Limette", 1, "Scheibe", None, True),
    ], instructions="Sirup und Minze ins Glas geben, Eis dazu, mit Prosecco und Soda auffüllen, sanft umrühren."),
    R(name="Limoncello Spritz", glass="Weinglas", ingredients=[
        ("Prosecco", 6, "cl", None, False),
        ("Limoncello", 4, "cl", None, False),
        ("Sodawasser", 2, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
        ("Zitrone", 1, "Scheibe", None, True),
    ], instructions="Eis ins Glas, Limoncello und Prosecco dazu, mit Soda abschließen."),
    R(name="Cuba Libre", glass="Longdrinkglas", ingredients=[
        ("Weißer Rum", 5, "cl", "oder brauner Rum", False),
        ("Cola", 12, "cl", None, False),
        ("Limette", 0.5, "Stk", None, False),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Limette ins Glas auspressen und die Hälfte dazulegen. Eis, Rum und Cola dazugeben, umrühren."),
    R(name="Moscow Mule", glass="Kupferbecher", ingredients=[
        ("Wodka", 5, "cl", None, False),
        ("Ginger Beer", 12, "cl", None, False),
        ("Limette", 1, "cl", "Saft", False),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Becher mit Eis füllen, Wodka und Limettensaft hinein, mit Ginger Beer auffüllen."),
    R(name="Dark ’n’ Stormy", glass="Longdrinkglas", ingredients=[
        ("Brauner Rum", 6, "cl", None, False),
        ("Ginger Beer", 10, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
        ("Limette", 1, "Scheibe", None, True),
    ], instructions="Glas mit Eis und Ginger Beer füllen, den Rum zum Schluss langsam obenauf gießen."),
    R(name="Margarita", glass="Cocktailschale", ingredients=[
        ("Tequila", 5, "cl", None, False),
        ("Triple Sec", 2, "cl", "z. B. Cointreau", False),
        ("Limette", 1.5, "cl", "Saft", False),
        ("Eiswürfel", None, None, None, False),
        ("Salz", None, None, "für den Glasrand", True),
    ], instructions="Glasrand nach Wunsch mit Limette befeuchten und in Salz tauchen. Zutaten mit Eis kräftig "
                    "schütteln und ins Glas abseihen."),
    R(name="Paloma", glass="Longdrinkglas", ingredients=[
        ("Tequila", 5, "cl", None, False),
        ("Grapefruitlimonade", 10, "cl", None, False),
        ("Limette", 1.5, "cl", "Saft", False),
        ("Eiswürfel", None, None, None, False),
        ("Salz", 1, "Prise", None, True),
    ], instructions="Eis ins Glas, Tequila und Limettensaft dazu, mit Grapefruitlimonade auffüllen."),
    R(name="Tequila Sunrise", glass="Longdrinkglas", ingredients=[
        ("Tequila", 4.5, "cl", None, False),
        ("Orangensaft", 9, "cl", None, False),
        ("Grenadine", 1.5, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Tequila und Orangensaft auf Eis ins Glas geben. Grenadine langsam hineinlaufen lassen, "
                    "sie sinkt nach unten – nicht umrühren."),
    R(name="Daiquiri", glass="Cocktailschale", ingredients=[
        ("Weißer Rum", 6, "cl", None, False),
        ("Limette", 2.5, "cl", "Saft", False),
        ("Zuckersirup", 1.5, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Alles mit Eis kräftig schütteln und in die vorgekühlte Schale abseihen."),
    R(name="Piña Colada", glass="Hurricane-Glas", ingredients=[
        ("Weißer Rum", 5, "cl", None, False),
        ("Kokoscreme", 3, "cl", None, False),
        ("Ananassaft", 5, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
        ("Ananas", 1, "Stück", None, True),
    ], instructions="Mit Eis kräftig schütteln oder im Mixer cremig mixen, ins Glas geben und garnieren."),
    R(name="Mai Tai", glass="Tumbler", ingredients=[
        ("Brauner Rum", 3, "cl", None, False),
        ("Weißer Rum", 3, "cl", None, False),
        ("Triple Sec", 1.5, "cl", None, False),
        ("Mandelsirup", 1.5, "cl", "Orgeat", False),
        ("Limette", 1, "cl", "Saft", False),
        ("Crushed Ice", None, None, None, False),
        ("Minze", 1, "Zweig", None, True),
    ], instructions="Zutaten mit Eis schütteln, auf Crushed Ice abseihen und mit Minze garnieren."),
    R(name="Long Island Iced Tea", glass="Longdrinkglas", ingredients=[
        ("Wodka", 1.5, "cl", None, False),
        ("Gin", 1.5, "cl", None, False),
        ("Weißer Rum", 1.5, "cl", None, False),
        ("Tequila", 1.5, "cl", None, False),
        ("Triple Sec", 1.5, "cl", None, False),
        ("Zitrone", 2.5, "cl", "Saft", False),
        ("Zuckersirup", 1.5, "cl", None, False),
        ("Cola", None, None, "zum Auffüllen", False),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Alle Spirituosen, Zitronensaft und Sirup auf Eis ins Glas geben, mit einem Schuss Cola "
                    "auffüllen und umrühren."),
    R(name="Whiskey Sour", glass="Tumbler", ingredients=[
        ("Bourbon", 4.5, "cl", None, False),
        ("Zitrone", 2.5, "cl", "Saft", False),
        ("Zuckersirup", 2, "cl", None, False),
        ("Eiweiß", 1, "Stk", "für Schaum", True),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Mit Eiweiß zuerst ohne Eis kräftig schütteln, dann mit Eis noch einmal. Auf frisches Eis "
                    "abseihen."),
    R(name="Amaretto Sour", glass="Tumbler", ingredients=[
        ("Amaretto", 4.5, "cl", None, False),
        ("Zitrone", 3, "cl", "Saft", False),
        ("Zuckersirup", 1, "cl", None, True),
        ("Eiweiß", 1, "Stk", "für Schaum", True),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Wie beim Whiskey Sour: erst ohne, dann mit Eis schütteln und auf Eis abseihen."),
    R(name="Old Fashioned", glass="Tumbler", ingredients=[
        ("Bourbon", 4.5, "cl", "oder Rye Whiskey", False),
        ("Zucker", 1, "Würfel", None, False),
        ("Angostura", 2, "Spritzer", None, False),
        ("Eiswürfel", None, None, None, False),
        ("Orange", 1, "Zeste", None, True),
    ], instructions="Zuckerwürfel mit Angostura und einem Spritzer Wasser im Glas auflösen. Eis und Whiskey "
                    "dazu, lange kalt rühren, mit Orangenzeste abspritzen."),
    R(name="Negroni", glass="Tumbler", ingredients=[
        ("Gin", 3, "cl", None, False),
        ("Campari", 3, "cl", None, False),
        ("Roter Wermut", 3, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
        ("Orange", 1, "Zeste", None, True),
    ], instructions="Alles auf Eis im Glas kalt rühren und mit Orangenzeste servieren."),
    R(name="Gin Basil Smash", glass="Tumbler", ingredients=[
        ("Gin", 6, "cl", None, False),
        ("Zitrone", 3, "cl", "Saft", False),
        ("Zuckersirup", 2, "cl", None, False),
        ("Basilikum", 1, "Handvoll", None, False),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Basilikum im Shaker andrücken, übrige Zutaten und Eis dazu, kräftig schütteln und doppelt "
                    "auf frisches Eis abseihen."),
    R(name="Cosmopolitan", glass="Cocktailschale", ingredients=[
        ("Wodka", 4, "cl", None, False),
        ("Triple Sec", 1.5, "cl", None, False),
        ("Limette", 1.5, "cl", "Saft", False),
        ("Cranberrysaft", 3, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Mit Eis schütteln und in die vorgekühlte Schale abseihen."),
    R(name="Sex on the Beach", glass="Longdrinkglas", ingredients=[
        ("Wodka", 4, "cl", None, False),
        ("Pfirsichlikör", 2, "cl", None, False),
        ("Orangensaft", 4, "cl", None, False),
        ("Cranberrysaft", 4, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Alle Zutaten auf Eis ins Glas geben und umrühren."),
    R(name="Espresso Martini", glass="Cocktailschale", ingredients=[
        ("Wodka", 5, "cl", None, False),
        ("Kaffeelikör", 3, "cl", None, False),
        ("Espresso", 3, "cl", "frisch", False),
        ("Zuckersirup", 1, "cl", None, True),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Sehr kräftig mit Eis schütteln, damit eine Crema entsteht, und in die Schale abseihen."),
    R(name="White Russian", glass="Tumbler", ingredients=[
        ("Wodka", 5, "cl", None, False),
        ("Kaffeelikör", 2, "cl", None, False),
        ("Sahne", 3, "cl", None, False),
        ("Eiswürfel", None, None, None, False),
    ], instructions="Wodka und Kaffeelikör auf Eis geben, die Sahne leicht angeschlagen obenauf setzen."),
    R(name="Lillet Wild Berry", glass="Weinglas", ingredients=[
        ("Lillet Blanc", 5, "cl", None, False),
        ("Wild Berry", 10, "cl", "Limonade", False),
        ("Eiswürfel", None, None, None, False),
        ("Beeren", None, None, "z. B. Himbeeren", True),
    ], instructions="Weinglas mit Eis füllen, Lillet und Wild Berry dazu, mit Beeren garnieren."),
    R(name="Kir Royal", glass="Sektflöte", ingredients=[
        ("Prosecco", 10, "cl", "oder Sekt, Crémant", False),
        ("Cassislikör", 1, "cl", None, False),
    ], instructions="Cassis in die Flöte geben und mit gut gekühltem Prosecco auffüllen."),
    R(name="Bellini", glass="Sektflöte", ingredients=[
        ("Prosecco", 10, "cl", None, False),
        ("Pfirsichpüree", 5, "cl", None, False),
    ], instructions="Püree in die Flöte geben und vorsichtig mit Prosecco aufgießen, kurz umrühren."),
    R(name="Virgin Mojito", glass="Longdrinkglas", alcohol_free=True, ingredients=[
        ("Limette", 0.5, "Stk", "in Spalten", False),
        ("Rohrzucker", 2, "TL", None, False),
        ("Minze", 10, "Blatt", None, False),
        ("Sodawasser", None, None, "zum Auffüllen", False),
        ("Crushed Ice", None, None, None, False),
    ], instructions="Wie der Mojito, nur ohne Rum: Limette und Zucker andrücken, Minze dazu, Eis und Soda."),
]
