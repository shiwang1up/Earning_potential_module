// This script populates the MongoDB database with our product rules.
const { MongoClient } = require('mongodb');

// Your MongoDB connection string. Replace if yours is different.
const uri = "mongodb://localhost:27017";
const client = new MongoClient(uri);

const products = [
    // Fast Income Products
    { name: "Personal Loan", type: "fast_income", platformEarningPercentage: 0.01, bankerSplitPercentage: 0.70 },
    { name: "Home Loan", type: "fast_income", platformEarningPercentage: 0.01, bankerSplitPercentage: 0.70 },
    { name: "Loan against Property", type: "fast_income", platformEarningPercentage: 0.01, bankerSplitPercentage: 0.70 },
    { name: "Business Loan", type: "fast_income", platformEarningPercentage: 0.01, bankerSplitPercentage: 0.70 },
    { name: "Loan on Mutual Funds", type: "fast_income", platformEarningPercentage: 0.005, bankerSplitPercentage: 0.70 },
    { name: "Loan on Shares", type: "fast_income", platformEarningPercentage: 0.005, bankerSplitPercentage: 0.70 },

    // Referral Products
    { name: "New Banker Referral", type: "referral", fixedAmount: 10000 },

    // Higher-Ticket Products
    {
        name: "Debt Fund Raise",
        type: "higher_ticket",
        totalFeePercentage: 0.02,
        splits: { lead: 0.20, execution: 0.50, platform: 0.30 }
    }
];

async function run() {
    try {
        await client.connect();
        const database = client.db('earning_potential'); // Create a database named 'banker_db'
        const productsCollection = database.collection('products'); // Create a collection named 'products'

        // Clear existing data to avoid duplicates
        await productsCollection.deleteMany({});
        console.log("🧹 Cleared existing products.");

        // Insert the new data
        const result = await productsCollection.insertMany(products);
        console.log(`✅ Successfully inserted ${result.insertedCount} products into the database.`);

    } finally {
        await client.close();
    }
}

run().catch(console.dir);