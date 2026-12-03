import "dotenv/config";
import sequelize from "./src/config/db.js";
import "./src/models/user.model.js";
import "./src/models/message.model.js";
import "./src/models/messageDeletion.model.js";

async function createTables() {
    try {
        await sequelize.authenticate();
        console.log("Connected to Neon via DIRECT_URL.");

        await sequelize.sync();
        console.log("All tables created successfully.");
    } catch (error) {
        console.error("Failed to create tables:", error);
    } finally {
        await sequelize.close();
    }
}

createTables();