const categories = [
  ['Kitchen Appliances', 'kitchen-appliances'],
  ['Home Furniture', 'home-furniture'],
  ['Cleaning Equipment', 'cleaning-equipment'],
  ['Bathroom Accessories', 'bathroom-accessories'],
  ['Home Decoration', 'home-decoration'],
  ['Electrical Appliances', 'electrical-appliances'],
  ['Kitchen Utensils', 'kitchen-utensils'],
  ['Bedding Products', 'bedding-products'],
  ['Storage Products', 'storage-products'],
  ['Home Safety Products', 'home-safety-products'],
];

const products = [
  ['kitchen-appliances', 'Ceramic Electric Kettle', 'A clean-lined kettle for a considered kitchen. Demo preview listing with sample pricing and stock; checkout is disabled for demo items.', 48000, 7, '/images/category-kitchen.jpg'],
  ['home-furniture', 'Handwoven Accent Chair', 'A sample accent chair to preview the HOME CORE furniture collection. Demo listing with illustrative pricing and stock; checkout is disabled.', 135000, 3, '/images/category-living.jpg'],
  ['cleaning-equipment', 'Microfiber Mop Set', 'A practical cleaning essential shown as a sample listing. Demo pricing and stock are illustrative; checkout is disabled.', 25000, 8, '/images/home-story.jpg'],
  ['bathroom-accessories', 'Cotton Bath Towel Set', 'Soft neutral towels for a calm bathroom. Demo listing with sample pricing and stock; checkout is disabled.', 32000, 10, '/images/category-bathroom.jpg'],
  ['home-decoration', 'Linen Cushion Cover Set', 'Textured cushion covers to bring a room together. Demo pricing and stock are illustrative; checkout is disabled.', 27000, 6, '/images/category-decor.jpg'],
  ['electrical-appliances', 'Rechargeable Table Fan', 'A compact fan for everyday comfort. Demo listing with sample pricing and stock; checkout is disabled.', 65000, 4, '/images/category-kitchen.jpg'],
  ['kitchen-utensils', 'Stoneware Dinnerware Set', 'A sample stoneware set for shared meals. Demo pricing and stock are illustrative; checkout is disabled.', 54000, 5, '/images/category-kitchen.jpg'],
  ['bedding-products', 'Cotton Bedding Set', 'A breathable bedding set in a relaxed neutral palette. Demo listing with sample pricing and stock; checkout is disabled.', 82000, 5, '/images/category-bedroom.jpg'],
  ['storage-products', 'Woven Storage Basket Set', 'Versatile baskets for keeping everyday essentials in order. Demo pricing and stock are illustrative; checkout is disabled.', 24000, 8, '/images/category-bedroom.jpg'],
  ['home-safety-products', 'Home Safety Smoke Alarm', 'A sample safety essential for the home. Demo listing with illustrative pricing and stock; checkout is disabled.', 42000, 4, '/images/home-story.jpg'],
];

export function ensureDemoCatalog(db) {
  const insertCategory = db.prepare('INSERT OR IGNORE INTO categories(name,slug) VALUES(?,?)');
  const getCategoryId = db.prepare('SELECT id FROM categories WHERE slug=?');
  const hasDemoProduct = db.prepare('SELECT id FROM products WHERE is_demo=1 AND name=?');
  const insertProduct = db.prepare(`
    INSERT OR IGNORE INTO products
      (seller_id,category_id,name,description,price_rwf,stock,image_url,is_demo,status)
    VALUES (NULL,?,?,?,?,?,?,1,'ACTIVE')
  `);

  db.transaction(() => {
    for (const category of categories) insertCategory.run(...category);
    for (const [slug, name, description, priceRwf, stock, imageUrl] of products) {
      if (hasDemoProduct.get(name)) continue;
      const category = getCategoryId.get(slug);
      if (!category) throw new Error(`Missing demo product category: ${slug}`);
      insertProduct.run(category.id, name, description, priceRwf, stock, imageUrl);
    }
  })();
}
