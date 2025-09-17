require('dotenv').config();
const { Client } = require('@notionhq/client');
const fs = require('fs');

class NotionFollowUpScanner {
    constructor(apiKey, followUpDatabaseId) {
        this.notion = new Client({ auth: apiKey });
        this.followUpDatabaseId = followUpDatabaseId;
        
        // Headers to look for (case insensitive)
        this.targetHeaders = [
            'follow up',
            'followup',
            'followups',
            'follow ups', 
            'follow-up',
            'follow-ups',
            'things to check out',
            'to check out',
            'action items',
            'todo',
            'to do',
            'next steps'
        ];
    }

    // Initialize the follow-up database if it doesn't exist
    async createFollowUpDatabase(parentPageId) {
        try {
            const database = await this.notion.databases.create({
                parent: { page_id: parentPageId },
                title: [{ text: { content: "Auto Follow-ups" } }],
                properties: {
                    "Task": {
                        title: {}
                    },
                    "Source Page": {
                        rich_text: {}
                    },
                    "Source URL": {
                        url: {}
                    },
                    "Date Added": {
                        created_time: {}
                    },
                    "Status": {
                        select: {
                            options: [
                                { name: "New", color: "red" },
                                { name: "In Progress", color: "yellow" },
                                { name: "Done", color: "green" }
                            ]
                        }
                    },
                    "Original Text": {
                        rich_text: {}
                    }
                }
            });
            
            console.log('Follow-up database created:', database.id);
            return database.id;
        } catch (error) {
            console.error('Error creating database:', error);
            throw error;
        }
    }

    // Get all pages in the workspace
    async getAllPages() {
        const pages = [];
        let cursor;
        
        try {
            do {
                const response = await this.notion.search({
                    filter: { property: 'object', value: 'page' },
                    start_cursor: cursor,
                    page_size: 100
                });
                
                pages.push(...response.results);
                cursor = response.next_cursor;
            } while (cursor);
            
            return pages;
        } catch (error) {
            console.error('Error fetching pages:', error);
            throw error;
        }
    }

    // Get page content blocks
    async getPageBlocks(pageId) {
        const blocks = [];
        let cursor;
        
        try {
            do {
                const response = await this.notion.blocks.children.list({
                    block_id: pageId,
                    start_cursor: cursor,
                    page_size: 100
                });
                
                blocks.push(...response.results);
                cursor = response.next_cursor;
            } while (cursor);
            
            return blocks;
        } catch (error) {
            console.error(`Error fetching blocks for page ${pageId}:`, error);
            return [];
        }
    }

    // Extract text from rich text array
    extractTextFromRichText(richTextArray) {
        if (!richTextArray || !Array.isArray(richTextArray)) return '';
        return richTextArray.map(text => text.plain_text || '').join('');
    }

    // Check if a block is a target header
    isTargetHeader(block) {
        if (!block || !['heading_1', 'heading_2', 'heading_3'].includes(block.type)) {
            return false;
        }
        
        const headerText = this.extractTextFromRichText(block[block.type]?.rich_text).toLowerCase().trim();
        
        return this.targetHeaders.some(target => 
            headerText.includes(target.toLowerCase())
        );
    }

    // Extract follow-up items from a page
    async extractFollowUpsFromPage(page) {
        const followUps = [];
        
        try {
            const blocks = await this.getPageBlocks(page.id);
            const pageTitle = this.getPageTitle(page);
            const pageUrl = page.url;
            
            let foundTargetHeader = false;
            let currentHeaderText = '';
            
            for (let i = 0; i < blocks.length; i++) {
                const block = blocks[i];
                
                // Check if this is a target header
                if (this.isTargetHeader(block)) {
                    foundTargetHeader = true;
                    currentHeaderText = this.extractTextFromRichText(block[block.type]?.rich_text);
                    continue;
                }
                
                // If we found a target header, look for list items
                if (foundTargetHeader) {
                    // Stop if we hit another header
                    if (['heading_1', 'heading_2', 'heading_3'].includes(block.type)) {
                        foundTargetHeader = false;
                        continue;
                    }
                    
                    // Extract list items
                    if (block.type === 'bulleted_list_item' || block.type === 'numbered_list_item') {
                        const itemText = this.extractTextFromRichText(block[block.type]?.rich_text);
                        
                        if (itemText.trim()) {
                            followUps.push({
                                task: itemText.trim(),
                                sourcePage: pageTitle,
                                sourceUrl: pageUrl,
                                originalText: itemText,
                                headerContext: currentHeaderText
                            });
                        }
                    }
                }
            }
        } catch (error) {
            console.error(`Error processing page ${page.id}:`, error);
        }
        
        return followUps;
    }

    // Get page title
    getPageTitle(page) {
        if (page.properties?.title?.title?.[0]?.plain_text) {
            return page.properties.title.title[0].plain_text;
        }
        
        // For pages without title property, try Name
        if (page.properties?.Name?.title?.[0]?.plain_text) {
            return page.properties.Name.title[0].plain_text;
        }
        
        return 'Untitled';
    }

    // Check if follow-up already exists in database
    async followUpExists(task, sourcePage) {
        try {
            const response = await this.notion.databases.query({
                database_id: this.followUpDatabaseId,
                filter: {
                    and: [
                        {
                            property: 'Task',
                            title: {
                                equals: task
                            }
                        },
                        {
                            property: 'Source Page',
                            rich_text: {
                                equals: sourcePage
                            }
                        }
                    ]
                }
            });
            
            return response.results.length > 0;
        } catch (error) {
            console.error('Error checking if follow-up exists:', error);
            return false;
        }
    }

    // Add follow-up to database
    async addFollowUpToDatabase(followUp) {
        try {
            // Check if it already exists
            const exists = await this.followUpExists(followUp.task, followUp.sourcePage);
            if (exists) {
                console.log(`Skipping duplicate: ${followUp.task}`);
                return null;
            }
            
            const response = await this.notion.pages.create({
                parent: { database_id: this.followUpDatabaseId },
                properties: {
                    "Task": {
                        title: [{ text: { content: followUp.task } }]
                    },
                    "Source Page": {
                        rich_text: [{ text: { content: followUp.sourcePage } }]
                    },
                    "Source URL": {
                        url: followUp.sourceUrl
                    },
                    "Status": {
                        select: { name: "New" }
                    },
                    "Original Text": {
                        rich_text: [{ text: { content: followUp.originalText } }]
                    }
                }
            });
            
            console.log(`Added: ${followUp.task} from ${followUp.sourcePage}`);
            return response;
        } catch (error) {
            console.error('Error adding follow-up:', error);
            return null;
        }
    }

    // Main scan function
    async scanWorkspace() {
        console.log('Starting workspace scan...');
        
        try {
            // Get all pages
            const pages = await this.getAllPages();
            console.log(`Found ${pages.length} pages to scan`);
            
            let totalFollowUps = 0;
            let addedFollowUps = 0;
            
            // Process each page
            for (const page of pages) {
                console.log(`Scanning: ${this.getPageTitle(page)}`);
                
                const followUps = await this.extractFollowUpsFromPage(page);
                totalFollowUps += followUps.length;
                
                // Add each follow-up to database
                for (const followUp of followUps) {
                    const result = await this.addFollowUpToDatabase(followUp);
                    if (result) addedFollowUps++;
                }
                
                // Rate limiting - be nice to the API
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            
            console.log(`Scan complete! Found ${totalFollowUps} follow-ups, added ${addedFollowUps} new items`);
            
        } catch (error) {
            console.error('Error during workspace scan:', error);
            throw error;
        }
    }
}

// Usage example
async function main() {
    // Get values from environment variables
    const NOTION_API_KEY = process.env.NOTION_API_KEY;
    const FOLLOW_UP_DATABASE_ID = process.env.FOLLOW_UP_DATABASE_ID;

    if (!NOTION_API_KEY || !FOLLOW_UP_DATABASE_ID) {
        console.error('Missing required environment variables:');
        console.error('- NOTION_API_KEY');
        console.error('- FOLLOW_UP_DATABASE_ID');
        process.exit(1);
    }

    const scanner = new NotionFollowUpScanner(NOTION_API_KEY, FOLLOW_UP_DATABASE_ID);
    
    try {
        await scanner.scanWorkspace();
    } catch (error) {
        console.error('Scan failed:', error);
    }
}

// Run the scanner
if (require.main === module) {
    main();
}

module.exports = NotionFollowUpScanner;
