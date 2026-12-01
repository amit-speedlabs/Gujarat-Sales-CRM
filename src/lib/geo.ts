// Master geography for cascading State → District → City dropdowns.
// Gujarat is complete at district level; other states hold the main districts
// and can be extended here (or moved to a DB table once Master Data editing is specified).

export type GeoData = Record<string, Record<string, string[]>>;

export const COUNTRIES = ["India"];

export const GEO: GeoData = {
  Gujarat: {
    Ahmedabad: ["Ahmedabad", "Sanand", "Dholka", "Viramgam", "Bavla", "Dhandhuka"],
    Amreli: ["Amreli", "Savarkundla", "Rajula", "Bagasara", "Babra"],
    Anand: ["Anand", "Vallabh Vidyanagar", "Petlad", "Khambhat", "Borsad", "Umreth"],
    Aravalli: ["Modasa", "Bayad", "Dhansura", "Malpur", "Meghraj"],
    Banaskantha: ["Palanpur", "Deesa", "Dhanera", "Tharad", "Ambaji", "Vadgam"],
    Bharuch: ["Bharuch", "Ankleshwar", "Jambusar", "Amod", "Jhagadia"],
    Bhavnagar: ["Bhavnagar", "Mahuva", "Palitana", "Sihor", "Talaja", "Gariadhar"],
    Botad: ["Botad", "Gadhada", "Barwala", "Ranpur"],
    "Chhota Udaipur": ["Chhota Udaipur", "Bodeli", "Pavi Jetpur", "Kavant"],
    Dahod: ["Dahod", "Jhalod", "Limkheda", "Devgadh Baria", "Fatepura"],
    Dang: ["Ahwa", "Saputara", "Waghai", "Subir"],
    "Devbhoomi Dwarka": ["Khambhalia", "Dwarka", "Okha", "Bhanvad", "Kalyanpur"],
    Gandhinagar: ["Gandhinagar", "Kalol", "Mansa", "Dehgam"],
    "Gir Somnath": ["Veraval", "Somnath", "Una", "Kodinar", "Talala", "Sutrapada"],
    Jamnagar: ["Jamnagar", "Dhrol", "Kalavad", "Jamjodhpur", "Lalpur", "Jodiya"],
    Junagadh: ["Junagadh", "Keshod", "Manavadar", "Mangrol", "Vanthali", "Visavadar"],
    Kheda: ["Nadiad", "Kheda", "Kapadvanj", "Mahudha", "Matar", "Thasra", "Dakor"],
    Kutch: ["Bhuj", "Gandhidham", "Anjar", "Mandvi", "Mundra", "Rapar", "Nakhatrana"],
    Mahisagar: ["Lunawada", "Balasinor", "Santrampur", "Virpur", "Khanpur"],
    Mehsana: ["Mehsana", "Visnagar", "Unjha", "Kadi", "Vijapur", "Becharaji"],
    Morbi: ["Morbi", "Wankaner", "Halvad", "Tankara", "Maliya"],
    Narmada: ["Rajpipla", "Kevadia", "Dediapada", "Tilakwada", "Garudeshwar"],
    Navsari: ["Navsari", "Bilimora", "Gandevi", "Chikhli", "Vansda", "Jalalpore"],
    "Panchmahal": ["Godhra", "Halol", "Kalol (Panchmahal)", "Shehera", "Morva Hadaf"],
    Patan: ["Patan", "Siddhpur", "Radhanpur", "Chanasma", "Harij", "Sami"],
    Porbandar: ["Porbandar", "Ranavav", "Kutiyana"],
    Rajkot: ["Rajkot", "Gondal", "Jetpur", "Dhoraji", "Upleta", "Jasdan", "Kotda Sangani"],
    Sabarkantha: ["Himmatnagar", "Idar", "Prantij", "Khedbrahma", "Talod", "Vadali"],
    Surat: ["Surat", "Bardoli", "Kamrej", "Olpad", "Mandvi (Surat)", "Mangrol (Surat)", "Kim"],
    Surendranagar: ["Surendranagar", "Wadhwan", "Dhrangadhra", "Limbdi", "Chotila", "Patdi"],
    Tapi: ["Vyara", "Songadh", "Valod", "Uchchhal", "Nizar"],
    Vadodara: ["Vadodara", "Padra", "Dabhoi", "Karjan", "Savli", "Waghodia"],
    Valsad: ["Valsad", "Vapi", "Pardi", "Umbergaon", "Dharampur", "Kaprada"],
  },
  Maharashtra: {
    Mumbai: ["Mumbai"],
    "Mumbai Suburban": ["Andheri", "Borivali", "Kurla", "Bandra"],
    Thane: ["Thane", "Kalyan", "Navi Mumbai", "Bhiwandi", "Mira-Bhayandar"],
    Pune: ["Pune", "Pimpri-Chinchwad", "Baramati", "Lonavala"],
    Nagpur: ["Nagpur", "Kamptee", "Umred"],
    Nashik: ["Nashik", "Malegaon", "Sinnar"],
    "Chhatrapati Sambhajinagar": ["Chhatrapati Sambhajinagar", "Paithan", "Vaijapur"],
    Kolhapur: ["Kolhapur", "Ichalkaranji"],
  },
  Rajasthan: {
    Jaipur: ["Jaipur", "Chomu", "Sanganer"],
    Jodhpur: ["Jodhpur", "Phalodi"],
    Udaipur: ["Udaipur", "Salumbar"],
    Kota: ["Kota", "Ramganj Mandi"],
    Ajmer: ["Ajmer", "Beawar", "Kishangarh"],
    Banswara: ["Banswara"],
    Dungarpur: ["Dungarpur", "Sagwara"],
    Sirohi: ["Sirohi", "Abu Road", "Mount Abu"],
  },
  "Madhya Pradesh": {
    Indore: ["Indore", "Mhow"],
    Bhopal: ["Bhopal", "Berasia"],
    Jabalpur: ["Jabalpur"],
    Gwalior: ["Gwalior"],
    Ujjain: ["Ujjain", "Nagda"],
    Ratlam: ["Ratlam", "Jaora"],
    Jhabua: ["Jhabua", "Petlawad"],
  },
  "Dadra and Nagar Haveli and Daman and Diu": {
    "Dadra and Nagar Haveli": ["Silvassa"],
    Daman: ["Daman"],
    Diu: ["Diu"],
  },
};

export const STATES = Object.keys(GEO);
