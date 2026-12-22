/* eslint-disable no-console */
// Seeds roles, staff accounts and a sample restaurant (branch, tables with QR tokens, menu).
// Safe to re-run: roles/users are upserted and sample data is only created once.
import 'dotenv/config';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const img = (id) => `https://images.unsplash.com/photo-${id}?w=800&q=80&auto=format&fit=crop`;
const token = () => crypto.randomBytes(36).toString('base64url');

const MENU = [
  {
    name: 'Starters', image: '1601050690597-df0568f70950',
    items: [
      { name: 'Paneer Tikka', price: 249, veg: true, img: '1567188040759-fb8a883dc6d8', best: true, prep: 15, short: 'Char-grilled cottage cheese, smoky tandoori marinade', addons: [['Extra mint chutney', 20]] },
      { name: 'Crispy Samosa (2 pcs)', price: 89, veg: true, img: '1601050690597-df0568f70950', prep: 10, short: 'Flaky pastry, spiced potato & peas' },
      { name: 'Chicken Tikka', price: 299, disc: 269, veg: false, img: '1599487488170-d11ec9c172f0', rec: true, prep: 18, short: 'Boneless chicken, yoghurt & spice, clay-oven roasted' },
    ],
  },
  {
    name: 'Main Course', image: '1585937421612-70a008356fbe',
    items: [
      { name: 'Butter Chicken', price: 349, veg: false, img: '1585937421612-70a008356fbe', best: true, prep: 20, short: 'Tandoori chicken in silky tomato-butter gravy',
        groups: [{ name: 'Portion', type: 'SINGLE', req: true, options: [['Half', 0, true], ['Full', 150]] }] },
      { name: 'Paneer Butter Masala', price: 299, veg: true, img: '1631452180519-c014fe946bc7', prep: 18, short: 'Soft paneer cubes in rich makhani gravy',
        groups: [{ name: 'Portion', type: 'SINGLE', req: true, options: [['Half', 0, true], ['Full', 120]] }] },
      { name: 'Garden Buddha Bowl', price: 279, veg: true, img: '1546069901-ba9599a7e63c', rec: true, prep: 12, short: 'Quinoa, roasted veggies, hummus, tahini' },
    ],
  },
  {
    name: 'Biryani', image: '1563379091339-03b21ab4a4f8',
    items: [
      { name: 'Hyderabadi Chicken Biryani', price: 329, veg: false, img: '1563379091339-03b21ab4a4f8', best: true, prep: 25, short: 'Dum-cooked basmati, tender chicken, saffron',
        groups: [{ name: 'Portion', type: 'SINGLE', req: true, options: [['Regular', 0, true], ['Large', 120]] }], addons: [['Extra raita', 30], ['Boiled egg', 25]] },
      { name: 'Veg Dum Biryani', price: 259, veg: true, img: '1589302168068-964664d93dc0', prep: 22, short: 'Fragrant rice layered with seasonal vegetables',
        groups: [{ name: 'Portion', type: 'SINGLE', req: true, options: [['Regular', 0, true], ['Large', 100]] }] },
    ],
  },
  {
    name: 'Pizza', image: '1565299624946-b28f40a0ae38',
    items: [
      { name: 'Margherita Pizza', price: 149, veg: true, img: '1574071318508-1cdbab80d002', best: true, prep: 15, short: 'San Marzano tomato, fresh mozzarella, basil',
        groups: [
          { name: 'Size', type: 'SINGLE', req: true, options: [['Small', 0, true], ['Medium', 100], ['Large', 200]] },
          { name: 'Crust', type: 'SINGLE', req: false, options: [['Classic hand-tossed', 0, true], ['Thin crust', 0], ['Cheese burst', 60]] },
        ],
        addons: [['Extra cheese', 30], ['Extra toppings', 40], ['Jalapeños', 25]] },
      { name: 'Farmhouse Pizza', price: 199, veg: true, img: '1513104890138-7c749659a591', prep: 16, short: 'Capsicum, onion, mushroom, sweet corn',
        groups: [{ name: 'Size', type: 'SINGLE', req: true, options: [['Small', 0, true], ['Medium', 100], ['Large', 200]] }],
        addons: [['Extra cheese', 30], ['Extra toppings', 40]] },
      { name: 'Pepperoni Pizza', price: 249, veg: false, img: '1565299624946-b28f40a0ae38', rec: true, prep: 16, short: 'Spicy pepperoni, mozzarella, oregano',
        groups: [{ name: 'Size', type: 'SINGLE', req: true, options: [['Small', 0, true], ['Medium', 100], ['Large', 200]] }],
        addons: [['Extra cheese', 30]] },
    ],
  },
  {
    name: 'Burgers', image: '1568901346375-23c9450c58cd',
    items: [
      { name: 'Classic Smash Burger', price: 229, veg: false, img: '1568901346375-23c9450c58cd', best: true, prep: 12, short: 'Double smashed patty, cheddar, house sauce',
        groups: [{ name: 'Make it a meal', type: 'MULTIPLE', req: false, max: 2, options: [['Fries', 60], ['Cold drink', 50]] }], addons: [['Extra cheese slice', 30], ['Bacon', 50]] },
      { name: 'Crispy Veg Burger', price: 169, veg: true, img: '1550547660-d9450f859349', prep: 10, short: 'Golden veggie patty, lettuce, chipotle mayo', addons: [['Extra cheese slice', 30]] },
    ],
  },
  {
    name: 'Chinese', image: '1585032226651-759b368d7246',
    items: [
      { name: 'Veg Hakka Noodles', price: 189, veg: true, img: '1585032226651-759b368d7246', prep: 12, short: 'Wok-tossed noodles, crunchy vegetables',
        groups: [{ name: 'Spice level', type: 'SINGLE', req: true, options: [['Mild', 0, true], ['Medium', 0], ['Hot', 0]] }] },
      { name: 'Chicken Fried Rice', price: 219, veg: false, img: '1512058564366-18510be2db19', prep: 12, short: 'Smoky wok rice, egg, spring onion' },
      { name: 'Steamed Dumplings', price: 199, veg: true, img: '1563245372-f21724e3856d', rec: true, prep: 15, short: 'Six delicate dumplings with chilli oil' },
    ],
  },
  {
    name: 'Beverages', image: '1544145945-f90425340c7e',
    items: [
      { name: 'Fresh Lime Mojito', price: 129, veg: true, img: '1544145945-f90425340c7e', best: true, prep: 5, short: 'Mint, lime, soda – refreshingly cold',
        groups: [{ name: 'Size', type: 'SINGLE', req: true, options: [['Regular', 0, true], ['Large', 40]] }] },
      { name: 'Fresh Orange Juice', price: 119, veg: true, img: '1497534446932-c925b458314e', prep: 5, short: 'Cold-pressed, no added sugar' },
      { name: 'Cappuccino', price: 139, veg: true, img: '1461023058943-07fcbe16d735', prep: 6, short: 'Double-shot espresso, velvety foam', addons: [['Extra shot', 40], ['Oat milk', 30]] },
      { name: 'Mango Smoothie', price: 149, veg: true, img: '1600628421055-4d30de868b8f', prep: 6, short: 'Alphonso mango, yoghurt, honey', stock: 25 },
    ],
  },
  {
    name: 'Desserts', image: '1551024601-bec78aea704b',
    items: [
      { name: 'Chocolate Truffle Cake', price: 179, veg: true, img: '1578985545062-69928b1d9587', best: true, prep: 5, short: 'Dark chocolate ganache, moist sponge' },
      { name: 'Gelato Trio', price: 159, veg: true, img: '1563805042-7684c019e1cb', prep: 5, short: 'Three scoops – vanilla, chocolate, strawberry' },
      { name: 'Glazed Donuts (2 pcs)', price: 119, veg: true, img: '1551024601-bec78aea704b', prep: 5, short: 'Freshly fried, sugar glazed', available: false },
    ],
  },
];

async function main() {
  console.log('Seeding roles…');
  const roles = {};
  for (const [name, description] of [['ADMIN', 'Full restaurant access'], ['MANAGER', 'Branch operations'], ['KITCHEN', 'Kitchen display only']]) {
    roles[name] = await prisma.role.upsert({ where: { name }, update: { description }, create: { name, description } });
  }

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@dineflow.com').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@123';
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: { name: 'Restaurant Admin', email: adminEmail, passwordHash: await bcrypt.hash(adminPassword, 12), roleId: roles.ADMIN.id },
  });

  let restaurant = await prisma.restaurant.findFirst({ orderBy: { id: 'asc' } });
  if (restaurant) {
    console.log(`Sample restaurant already exists (${restaurant.name}) – skipping sample data.`);
    return;
  }

  console.log('Creating sample restaurant…');
  restaurant = await prisma.restaurant.create({
    data: {
      name: 'DineFlow Bistro',
      slug: 'dineflow-bistro',
      description: 'Modern Indian & global comfort food, cooked fresh to order.',
      email: 'hello@dineflow.local',
      phone: '+91 98765 43210',
      address: '12 MG Road, Bengaluru, Karnataka 560001',
      bannerUrl: img('1517248135467-4c7edcad34c4'),
      settings: {
        create: {
          gstPercent: 5,
          serviceChargePercent: 0,
          welcomeMessage: 'Explore our menu and order your favourites.',
          offerText: 'Use code WELCOME10 for 10% off your first order',
        },
      },
    },
  });

  const branch = await prisma.branch.create({
    data: { restaurantId: restaurant.id, name: 'MG Road', code: 'BLR-MG', city: 'Bengaluru', address: restaurant.address, phone: restaurant.phone, openingTime: '10:00', closingTime: '23:00' },
  });

  const staffPassword = await bcrypt.hash('Manager@123', 12);
  await prisma.user.upsert({
    where: { email: 'manager@dineflow.com' },
    update: {},
    create: { name: 'Riya Sharma', email: 'manager@dineflow.com', phone: '+91 90000 11111', passwordHash: staffPassword, roleId: roles.MANAGER.id, branchId: branch.id },
  });
  await prisma.user.upsert({
    where: { email: 'kitchen@dineflow.com' },
    update: {},
    create: { name: 'Kitchen Display', email: 'kitchen@dineflow.com', passwordHash: await bcrypt.hash('Kitchen@123', 12), roleId: roles.KITCHEN.id, branchId: branch.id },
  });

  console.log('Creating tables + QR tokens…');
  for (let i = 1; i <= 10; i += 1) {
    const tableNumber = `T${String(i).padStart(2, '0')}`;
    await prisma.restaurantTable.create({
      data: { branchId: branch.id, tableNumber, capacity: i <= 4 ? 2 : i <= 8 ? 4 : 6, tokens: { create: { token: token() } } },
    });
  }

  console.log('Creating menu…');
  for (const [ci, cat] of MENU.entries()) {
    const category = await prisma.category.create({
      data: { restaurantId: restaurant.id, name: cat.name, imageUrl: img(cat.image), displayOrder: ci },
    });
    for (const [ii, it] of cat.items.entries()) {
      await prisma.menuItem.create({
        data: {
          restaurantId: restaurant.id,
          categoryId: category.id,
          name: it.name,
          imageUrl: img(it.img),
          shortDescription: it.short,
          description: `${it.short}. Prepared fresh in our kitchen with hand-picked ingredients.`,
          price: it.price,
          discountedPrice: it.disc ?? null,
          isVeg: it.veg,
          prepTimeMinutes: it.prep,
          isBestseller: Boolean(it.best),
          isRecommended: Boolean(it.rec),
          isAvailable: it.available !== false,
          stockQuantity: it.stock ?? null,
          displayOrder: ii,
          addons: { create: (it.addons || []).map(([name, price]) => ({ name, price })) },
          customizationGroups: {
            create: (it.groups || []).map((g, gi) => ({
              name: g.name,
              selectionType: g.type,
              isRequired: g.req,
              maxSelect: g.type === 'MULTIPLE' ? g.max ?? null : 1,
              displayOrder: gi,
              options: { create: g.options.map(([name, priceDelta, isDefault]) => ({ name, priceDelta, isDefault: Boolean(isDefault) })) },
            })),
          },
        },
      });
    }
  }

  await prisma.coupon.create({
    data: { restaurantId: restaurant.id, code: 'WELCOME10', description: '10% off, up to ₹100', discountType: 'PERCENT', value: 10, minOrderAmount: 199, maxDiscount: 100 },
  });

  const tables = await prisma.restaurantTable.findMany({ include: { tokens: true }, take: 2, orderBy: { tableNumber: 'asc' } });
  console.log('\nSeed complete.');
  console.log(`  Admin:   ${adminEmail} / ${adminPassword}`);
  console.log('  Manager: manager@dineflow.com / Manager@123');
  console.log('  Kitchen: kitchen@dineflow.com / Kitchen@123');
  for (const t of tables) console.log(`  ${t.tableNumber} menu URL: ${(process.env.FRONTEND_URL || 'http://localhost:3000')}/menu?table=${t.tokens[0].token}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
