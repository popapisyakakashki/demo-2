const db = require("./db");
const { Category, User, Product, Order } = require("./models");
const { variantA: data } = require("./data/mockData.json");

async function seed() {
  await db.transaction(async (transaction) => {
    // Параллельные запуски seed инициализируют базу только один раз.
    await db.query("SELECT pg_advisory_xact_lock(7123107)", { transaction });
    await db.sync({ transaction });
    if (await Category.count({ transaction })) {
      console.log("Каталог уже заполнен. Текущие заказы и остатки сохранены.");
      return;
    }
    await Category.bulkCreate(data.categories, { transaction });
    await User.bulkCreate(data.users.map((user) => ({
      id: user.id, login: user.login, fullName: user.full_name, role: user.role_code,
    })), { transaction });
    await Product.bulkCreate(data.products.map((product) => ({
      id: product.id, name: product.name, description: product.description,
      price: product.base_price, image: product.image || null, categoryId: product.category_id,
      brand: product.manufacturer_name, composition: product.composition,
      sizes: product.variants.map((variant) => variant.size),
      stock: product.variants.reduce((sum, variant) => sum + variant.quantity, 0),
    })), { transaction, validate: true });
    const orders = data.orders.flatMap((order) => order.items.map((item) => ({
      userId: order.user_id, productId: item.product_id, quantity: item.quantity,
      totalPrice: item.quantity * item.unit_price, status: "completed",
      createdAt: new Date(order.order_date + "T00:00:00Z"),
    })));
    await Order.bulkCreate(orders, { transaction, validate: true });
    console.log(`Загружено моделей: ${data.products.length}, строк заказов: ${orders.length}.`);
  });
}

seed().catch((error) => {
  console.error("Ошибка заполнения базы:", error.message);
  process.exitCode = 1;
}).finally(() => db.close());
