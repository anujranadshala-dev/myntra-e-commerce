import { Product } from '../types';

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-101',
    title: 'Men Slim Fit Printed Casual Shirt',
    brand: 'Roadster',
    description: 'Cotton breathable casual printed shirt with buttoned placket, curved hemline, and chest patch pocket.',
    category: 'Men',
    subCategory: 'Topwear',
    images: [
      'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1620012253295-c15cc3e65df4?auto=format&fit=crop&q=80&w=800'
    ],
    price: 799,
    originalPrice: 1599,
    discountPercentage: 50,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    stock: 45,
    rating: 4.3,
    ratingsCount: 1240,
    isTrending: true,
    isNewArrival: false,
    tags: ['Printed', 'Casual', 'Summer', 'Cotton'],
    specifications: {
      'Fabric': '100% Cotton',
      'Fit': 'Slim Fit',
      'Sleeve Length': 'Long Sleeves',
      'Collar': 'Spread Collar',
      'Pattern': 'Geometric Print',
      'Wash Care': 'Machine Wash'
    }
  },
  {
    id: 'prod-102',
    title: 'Women Floral Printed A-Line Ethnic Kurta',
    brand: 'Anouk',
    description: 'Elegant mustard yellow floral printed A-line kurta with round neck, three-quarter sleeves, and flared hem.',
    category: 'Women',
    subCategory: 'Indianwear',
    images: [
      'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&q=80&w=800'
    ],
    price: 999,
    originalPrice: 2499,
    discountPercentage: 60,
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: 32,
    rating: 4.6,
    ratingsCount: 2890,
    isTrending: true,
    isNewArrival: true,
    tags: ['Kurta', 'Floral', 'Ethnic', 'Festive'],
    specifications: {
      'Fabric': 'Viscose Rayon',
      'Fit': 'Regular Fit',
      'Sleeve Length': '3/4 Sleeves',
      'Neck': 'Round Neck',
      'Length': 'Calf Length'
    }
  },
  {
    id: 'prod-103',
    title: 'Unisex Revolution 6 Running Shoes',
    brand: 'Nike',
    description: 'Lightweight breathable mesh running shoes with foam midsole for responsive cushioning and plush comfort.',
    category: 'Footwear',
    subCategory: 'Sports Shoes',
    images: [
      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1608231387042-66d1773070a5?auto=format&fit=crop&q=80&w=800'
    ],
    price: 2995,
    originalPrice: 3695,
    discountPercentage: 19,
    sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'],
    stock: 20,
    rating: 4.7,
    ratingsCount: 4520,
    isTrending: true,
    isNewArrival: false,
    tags: ['Running', 'Sports', 'Nike', 'Sneakers'],
    specifications: {
      'Upper Material': 'Breathable Mesh',
      'Sole Material': 'Rubber Traction',
      'Closure': 'Lace-Up',
      'Fastening': 'Laces',
      'Ankle Height': 'Regular'
    }
  },
  {
    id: 'prod-104',
    title: 'Men Solid Biker Leather Jacket',
    brand: 'HRX',
    description: 'Black solid biker leather jacket with zip closure, stand collar, two pockets, and polyester lining.',
    category: 'Men',
    subCategory: 'Jackets',
    images: [
      'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1521223890158-f9f7c3d5d504?auto=format&fit=crop&q=80&w=800'
    ],
    price: 2499,
    originalPrice: 4999,
    discountPercentage: 50,
    sizes: ['M', 'L', 'XL'],
    stock: 18,
    rating: 4.4,
    ratingsCount: 880,
    isTrending: false,
    isNewArrival: true,
    tags: ['Biker', 'Leather', 'Winter', 'HRX'],
    specifications: {
      'Material': 'Synthetic Faux Leather',
      'Closure': 'Zipper',
      'Lining': 'Polyester',
      'Collar': 'Stand Collar'
    }
  },
  {
    id: 'prod-105',
    title: 'Women High-Rise Stretch Denim Jeans',
    brand: "Levi's",
    description: 'Classic high-rise dark indigo denim jeans with super stretch fabric, 5 pockets, and zip fly.',
    category: 'Women',
    subCategory: 'Bottomwear',
    images: [
      'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1582552938357-32b906df40cb?auto=format&fit=crop&q=80&w=800'
    ],
    price: 1899,
    originalPrice: 3299,
    discountPercentage: 42,
    sizes: ['26', '28', '30', '32'],
    stock: 25,
    rating: 4.5,
    ratingsCount: 1750,
    isTrending: true,
    isNewArrival: false,
    tags: ['Jeans', 'Denim', 'High-Rise', 'Levis'],
    specifications: {
      'Fabric': 'Cotton Stretch Blend',
      'Waist Rise': 'High Rise',
      'Fit': 'Skinny Fit',
      'Length': 'Regular'
    }
  },
  {
    id: 'prod-106',
    title: 'Kids Boys Printed Cotton T-Shirt & Shorts Set',
    brand: 'Nautica Kids',
    description: 'Comfortable pure cotton graphic printed crew neck t-shirt paired with matching drawstring shorts.',
    category: 'Kids',
    subCategory: 'Boys Clothing',
    images: [
      'https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1622290291468-a28f7a7dc6a8?auto=format&fit=crop&q=80&w=800'
    ],
    price: 699,
    originalPrice: 1399,
    discountPercentage: 50,
    sizes: ['2-3Y', '3-4Y', '4-5Y', '5-6Y'],
    stock: 50,
    rating: 4.2,
    ratingsCount: 620,
    isTrending: false,
    isNewArrival: true,
    tags: ['Kids', 'Boys', 'Cotton', 'Summer Set'],
    specifications: {
      'Fabric': '100% Cotton',
      'Neck': 'Crew Neck',
      'Waistband': 'Elasticated Drawstring'
    }
  },
  {
    id: 'prod-107',
    title: 'Minimalist Ceramic Table Lamp & Bedside Light',
    brand: 'Home Centre',
    description: 'Modern ambient ceramic table lamp with linen fabric shade for cozy bedroom and living space lighting.',
    category: 'Home & Living',
    subCategory: 'Lighting',
    images: [
      'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&q=80&w=800'
    ],
    price: 1499,
    originalPrice: 2999,
    discountPercentage: 50,
    sizes: ['One Size'],
    stock: 15,
    rating: 4.8,
    ratingsCount: 310,
    isTrending: true,
    isNewArrival: false,
    tags: ['Home', 'Lighting', 'Lamp', 'Decor'],
    specifications: {
      'Base Material': 'Ceramic',
      'Shade Material': 'Linen',
      'Power Source': 'Electric Corded',
      'Bulb Type': 'E27 Warm Light'
    }
  },
  {
    id: 'prod-108',
    title: 'Hydrating Vitamin C Glow Face Serum (30ml)',
    brand: 'MACCARON',
    description: 'Dermatologically tested Vitamin C face serum infused with Hyaluronic Acid for radiant skin tone.',
    category: 'Beauty',
    subCategory: 'Skincare',
    images: [
      'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&q=80&w=800',
      'https://images.unsplash.com/photo-1608248597261-71e988225e6e?auto=format&fit=crop&q=80&w=800'
    ],
    price: 499,
    originalPrice: 899,
    discountPercentage: 44,
    sizes: ['30 ml'],
    stock: 80,
    rating: 4.5,
    ratingsCount: 5410,
    isTrending: true,
    isNewArrival: false,
    tags: ['Beauty', 'Skincare', 'Serum', 'Vitamin C'],
    specifications: {
      'Skin Type': 'All Skin Types',
      'Key Ingredients': 'Vitamin C 15%, Hyaluronic Acid',
      'Formulation': 'Serum',
      'Volume': '30 ml'
    }
  }
];
