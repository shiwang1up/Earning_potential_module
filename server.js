// This script populates the MongoDB database and runs the calculation server.
const { MongoClient } = require('mongodb');
const express = require('express');

// --- DATABASE CONFIGURATION ---
const uri = "mongodb://localhost:27017";
const client = new MongoClient(uri);
const dbName = 'earning_potential';
const collectionName = 'products';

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

// --- DATABASE SEEDING FUNCTION ---
async function seedDatabase() {
    try {
        await client.connect();
        console.log("💿 Connected to MongoDB for seeding.");
        const database = client.db(dbName);
        const productsCollection = database.collection(collectionName);
        await productsCollection.deleteMany({});
        const result = await productsCollection.insertMany(products);
        console.log(`🌱 Successfully seeded ${result.insertedCount} products into the database.`);
    } finally {
        await client.close();
        console.log("🔚 MongoDB seeding connection closed.");
    }
}


// --- EXPRESS API SERVER ---
const app = express();
const PORT = 3000;
app.use(express.json());

// Main API Endpoint
app.post('/api/calculate-earning', async (req, res) => {
    // The API now expects an array of deals in the request body
    const { deals } = req.body;

    if (!Array.isArray(deals) || deals.length === 0) {
        return res.status(400).json({ error: "Request body must be an object with a 'deals' array." });
    }

    let grandTotalEarning = 0;
    const breakdown = []; // To store results of each calculation
    let productRules = {};

    try {
        // Fetch the latest rules from the database for every request
        await client.connect();
        const database = client.db(dbName);
        const productsCollection = database.collection(collectionName);
        const allProducts = await productsCollection.find({}).toArray();

        // Convert the array of products into a key-value map for easy lookup
        productRules = allProducts.reduce((map, product) => {
            map[product.name] = product;
            return map;
        }, {});

    } catch (dbError) {
        console.error("Database connection failed:", dbError);
        return res.status(500).json({ error: "Could not connect to the database to fetch product rules." });
    } finally {
        await client.close();
    }

    // Loop through each deal provided in the request
    for (const deal of deals) {
        const { dealType, productName, recommendedBusinessValue, numberOfUnits, dealValue } = deal;
        let dealEarning = 0;
        let calculationSteps = [];

        switch (dealType) {
            case 'fast_income': {
                const rule = productRules[productName];
                if (!rule) return res.status(400).json({ error: `Product rule for '${productName}' not found.` });

                const units = numberOfUnits || 1;
                const platformEarning = recommendedBusinessValue * rule.platformEarningPercentage;
                const singleUnitEarning = platformEarning * rule.bankerSplitPercentage;
                dealEarning = singleUnitEarning * units;

                calculationSteps.push({ step: "Calculate Platform Earning", details: `₹${recommendedBusinessValue.toLocaleString('en-IN')} * ${rule.platformEarningPercentage * 100}% = ₹${platformEarning.toLocaleString('en-IN')}` });
                calculationSteps.push({ step: "Calculate Single Unit Banker Earning", details: `₹${platformEarning.toLocaleString('en-IN')} * ${rule.bankerSplitPercentage * 100}% = ₹${singleUnitEarning.toLocaleString('en-IN')}` });
                calculationSteps.push({ step: "Calculate Total Earning for Product", details: `₹${singleUnitEarning.toLocaleString('en-IN')} * ${units} Units = ₹${dealEarning.toLocaleString('en-IN')}` });
                break;
            }
            case 'referral': {
                const rule = productRules["New Banker Referral"];
                const units = numberOfUnits || 1;
                dealEarning = rule.fixedAmount * units;

                calculationSteps.push({ step: "Calculate Total Earning for Product", details: `₹${rule.fixedAmount.toLocaleString('en-IN')} (fixed) * ${units} Units = ₹${dealEarning.toLocaleString('en-IN')}` });
                break;
            }
            case 'higher_ticket': {
                const { isProvided, isExecuting } = deal;
                if (isProvided === undefined || isExecuting === undefined) {
                    return res.status(400).json({ error: "Fields 'isProvided' and 'isExecuting' are required for higher_ticket deals." });
                }

                const rule = productRules[productName];
                if (!rule) return res.status(400).json({ error: `Product rule for '${productName}' not found.` });

                const units = numberOfUnits || 1;

                const totalMandateFee = dealValue * rule.totalFeePercentage;
                calculationSteps.push({ step: "Calculate Total Mandate Fee (per unit)", details: `₹${dealValue.toLocaleString('en-IN')} * ${rule.totalFeePercentage * 100}% = ₹${totalMandateFee.toLocaleString('en-IN')}` });

                let singleUnitEarning = 0;
                let roleDetails = [];

                if (isProvided) {
                    const providedEarning = totalMandateFee * rule.splits.lead;
                    singleUnitEarning += providedEarning;
                    roleDetails.push(`Lead/Provided share (${rule.splits.lead * 100}%): ₹${providedEarning.toLocaleString('en-IN')}`);
                }

                if (isExecuting) {
                    const executingEarning = totalMandateFee * rule.splits.execution;
                    singleUnitEarning += executingEarning;
                    roleDetails.push(`Execution share (${rule.splits.execution * 100}%): ₹${executingEarning.toLocaleString('en-IN')}`);
                }

                if (roleDetails.length > 0) {
                    calculationSteps.push({ step: "Calculate Banker Earning Breakdown (per unit)", details: roleDetails.join(' + ') });
                }
                
                calculationSteps.push({ step: "Total Banker Earning (per unit)", details: `₹${singleUnitEarning.toLocaleString('en-IN')}` });

                dealEarning = singleUnitEarning * units;

                calculationSteps.push({ step: "Calculate Total Earning for Product", details: `₹${singleUnitEarning.toLocaleString('en-IN')} * ${units} Units = ₹${dealEarning.toLocaleString('en-IN')}` });
                break;
            }
            default:
                return res.status(400).json({ error: `Invalid 'dealType' provided: ${dealType}` });
        }

        grandTotalEarning += dealEarning;
        breakdown.push({
            inputs: deal,
            earning: dealEarning,
            calculationSteps
        });
    }

    // Send the successful response with the grand total and a breakdown
    res.json({
        breakdown,
        totalBankerEarning: grandTotalEarning
    });
});

// --- SCRIPT EXECUTION ---
app.listen(PORT, () => {
    console.log(`✅ Calculation server is running on http://localhost:${PORT}`);
    // Optional: run the seeding function when the server starts
    seedDatabase().catch(console.dir);
});