// blockchain.js - Core blockchain implementation

const crypto = require('crypto');

/**
 * Block class representing a single block in the blockchain
 */
class Block {
  constructor(index, timestamp, transactions, previousHash = '', nonce = 0) {
    this.index = index;
    this.timestamp = timestamp;
    this.transactions = transactions;
    this.previousHash = previousHash;
    this.nonce = nonce;
    this.hash = '';
  }

  /**
   * Calculate SHA-256 hash of the block
   */
  calculateHash() {
    const data = this.index + 
                 this.timestamp + 
                 JSON.stringify(this.transactions) + 
                 this.previousHash + 
                 this.nonce;
    
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Mine block with Proof of Work (difficulty: hash must start with '0000')
   */
  mineBlock(difficulty = 4) {
    const target = '0'.repeat(difficulty);
    
    console.log(`Mining block ${this.index}...`);
    const startTime = Date.now();
    
    while (this.hash.substring(0, difficulty) !== target) {
      this.nonce++;
      this.hash = this.calculateHash();
    }
    
    const endTime = Date.now();
    console.log(`Block ${this.index} mined: ${this.hash} (${endTime - startTime}ms, nonce: ${this.nonce})`);
  }
}

/**
 * Blockchain class managing a chain of blocks
 */
class Blockchain {
  constructor(name, parentHash = null, chainType = 'department') {
    this.name = name;
    this.chainType = chainType; // 'department', 'class', or 'student'
    this.chain = [];
    this.difficulty = 4; // PoW difficulty (hash must start with '0000')
    this.createGenesisBlock(parentHash);
  }

  /**
   * Create the genesis (first) block
   * For department chains: parentHash is '0'
   * For class chains: parentHash is latest hash from parent department chain
   * For student chains: parentHash is latest hash from parent class chain
   */
  createGenesisBlock(parentHash) {
    const genesis = new Block(
      0,
      Date.now(),
      {
        type: 'genesis',
        name: this.name,
        chainType: this.chainType
      },
      parentHash || '0',
      0
    );
    
    // Genesis blocks are pre-mined with a simple hash
    genesis.hash = genesis.calculateHash();
    this.chain.push(genesis);
    
    console.log(`Genesis block created for ${this.name}`);
  }

  /**
   * Get the latest block in the chain
   */
  getLatestBlock() {
    return this.chain[this.chain.length - 1];
  }

  /**
   * Add a new block to the chain with mining
   */
  addBlock(transactions) {
    const newBlock = new Block(
      this.chain.length,
      Date.now(),
      transactions,
      this.getLatestBlock().hash
    );
    
    newBlock.mineBlock(this.difficulty);
    this.chain.push(newBlock);
    
    return newBlock;
  }

  /**
   * Validate the entire blockchain
   * Checks:
   * 1. Each block's hash is correctly calculated
   * 2. Each block's previousHash matches the previous block's hash
   * 3. Each block satisfies PoW (hash starts with '0000')
   */
  isValid() {
    // Genesis block validation
    const genesisBlock = this.chain[0];
    if (genesisBlock.hash !== genesisBlock.calculateHash()) {
      console.error(`Genesis block hash mismatch in ${this.name}`);
      return false;
    }

    // Validate rest of the chain
    for (let i = 1; i < this.chain.length; i++) {
      const currentBlock = this.chain[i];
      const previousBlock = this.chain[i - 1];

      // Recalculate and verify hash
      const recalculatedHash = currentBlock.calculateHash();
      if (currentBlock.hash !== recalculatedHash) {
        console.error(`Block ${i} hash mismatch in ${this.name}`);
        console.error(`Stored: ${currentBlock.hash}`);
        console.error(`Calculated: ${recalculatedHash}`);
        return false;
      }

      // Verify link to previous block
      if (currentBlock.previousHash !== previousBlock.hash) {
        console.error(`Block ${i} previousHash mismatch in ${this.name}`);
        console.error(`Expected: ${previousBlock.hash}`);
        console.error(`Found: ${currentBlock.previousHash}`);
        return false;
      }

      // Verify PoW
      if (!currentBlock.hash.startsWith('0'.repeat(this.difficulty))) {
        console.error(`Block ${i} does not satisfy PoW in ${this.name}`);
        return false;
      }
    }

    return true;
  }

  /**
   * Get all blocks in the chain
   */
  getAllBlocks() {
    return this.chain;
  }

  /**
   * Get specific block by index
   */
  getBlock(index) {
    return this.chain[index];
  }

  /**
   * Export chain to JSON
   */
  toJSON() {
    return {
      name: this.name,
      chainType: this.chainType,
      difficulty: this.difficulty,
      blocks: this.chain,
      isValid: this.isValid()
    };
  }
}

/**
 * Multi-Layer Blockchain Manager
 * Manages the 3-layer hierarchical blockchain structure:
 * Layer 1: Department Blockchains
 * Layer 2: Class Blockchains (children of departments)
 * Layer 3: Student Blockchains (children of classes)
 */
class BlockchainManager {
  constructor() {
    this.departmentChains = {}; // Layer 1
    this.classChains = {};       // Layer 2
    this.studentChains = {};     // Layer 3
  }

  // ============== DEPARTMENT OPERATIONS (Layer 1) ==============

  /**
   * Create a new department blockchain
   */
  createDepartmentChain(departmentId, departmentName) {
    if (this.departmentChains[departmentId]) {
      throw new Error(`Department chain ${departmentId} already exists`);
    }

    const chain = new Blockchain(`Department: ${departmentName}`, null, 'department');
    this.departmentChains[departmentId] = chain;

    // Add creation block
    chain.addBlock({
      type: 'department_created',
      departmentId,
      name: departmentName,
      timestamp: Date.now()
    });

    return chain;
  }

  /**
   * Update department (adds new block, doesn't modify existing blocks)
   */
  updateDepartment(departmentId, updates) {
    const chain = this.departmentChains[departmentId];
    if (!chain) {
      throw new Error(`Department chain ${departmentId} not found`);
    }

    return chain.addBlock({
      type: 'department_updated',
      departmentId,
      ...updates,
      timestamp: Date.now()
    });
  }

  /**
   * Delete department (adds deletion block, doesn't remove chain)
   */
  deleteDepartment(departmentId) {
    const chain = this.departmentChains[departmentId];
    if (!chain) {
      throw new Error(`Department chain ${departmentId} not found`);
    }

    return chain.addBlock({
      type: 'department_deleted',
      departmentId,
      status: 'deleted',
      timestamp: Date.now()
    });
  }

  // ============== CLASS OPERATIONS (Layer 2) ==============

  /**
   * Create a new class blockchain (child of department chain)
   */
  createClassChain(classId, className, departmentId) {
    if (this.classChains[classId]) {
      throw new Error(`Class chain ${classId} already exists`);
    }

    const parentChain = this.departmentChains[departmentId];
    if (!parentChain) {
      throw new Error(`Parent department chain ${departmentId} not found`);
    }

    // Genesis block uses parent department's latest hash
    const parentHash = parentChain.getLatestBlock().hash;
    const chain = new Blockchain(`Class: ${className}`, parentHash, 'class');
    this.classChains[classId] = chain;

    // Add creation block
    chain.addBlock({
      type: 'class_created',
      classId,
      name: className,
      departmentId,
      timestamp: Date.now()
    });

    return chain;
  }

  /**
   * Update class (adds new block)
   */
  updateClass(classId, updates) {
    const chain = this.classChains[classId];
    if (!chain) {
      throw new Error(`Class chain ${classId} not found`);
    }

    return chain.addBlock({
      type: 'class_updated',
      classId,
      ...updates,
      timestamp: Date.now()
    });
  }

  /**
   * Delete class (adds deletion block)
   */
  deleteClass(classId) {
    const chain = this.classChains[classId];
    if (!chain) {
      throw new Error(`Class chain ${classId} not found`);
    }

    return chain.addBlock({
      type: 'class_deleted',
      classId,
      status: 'deleted',
      timestamp: Date.now()
    });
  }

  // ============== STUDENT OPERATIONS (Layer 3) ==============

  /**
   * Create a new student blockchain (child of class chain)
   */
  createStudentChain(studentId, studentData, classId) {
    if (this.studentChains[studentId]) {
      throw new Error(`Student chain ${studentId} already exists`);
    }

    const parentChain = this.classChains[classId];
    if (!parentChain) {
      throw new Error(`Parent class chain ${classId} not found`);
    }

    // Genesis block uses parent class's latest hash
    const parentHash = parentChain.getLatestBlock().hash;
    const chain = new Blockchain(`Student: ${studentData.name}`, parentHash, 'student');
    this.studentChains[studentId] = chain;

    // Add creation block
    chain.addBlock({
      type: 'student_created',
      studentId,
      ...studentData,
      classId,
      timestamp: Date.now()
    });

    return chain;
  }

  /**
   * Update student (adds new block)
   */
  updateStudent(studentId, updates) {
    const chain = this.studentChains[studentId];
    if (!chain) {
      throw new Error(`Student chain ${studentId} not found`);
    }

    return chain.addBlock({
      type: 'student_updated',
      studentId,
      ...updates,
      timestamp: Date.now()
    });
  }

  /**
   * Delete student (adds deletion block)
   */
  deleteStudent(studentId) {
    const chain = this.studentChains[studentId];
    if (!chain) {
      throw new Error(`Student chain ${studentId} not found`);
    }

    return chain.addBlock({
      type: 'student_deleted',
      studentId,
      status: 'deleted',
      timestamp: Date.now()
    });
  }

  /**
   * Mark attendance for a student
   */
  markAttendance(studentId, attendanceData) {
    const chain = this.studentChains[studentId];
    if (!chain) {
      throw new Error(`Student chain ${studentId} not found`);
    }

    return chain.addBlock({
      type: 'attendance',
      studentId,
      status: attendanceData.status, // 'Present', 'Absent', or 'Leave'
      date: attendanceData.date || new Date().toISOString().split('T')[0],
      remarks: attendanceData.remarks || '',
      timestamp: Date.now()
    });
  }

  /**
   * Get attendance history for a student
   */
  getStudentAttendance(studentId) {
    const chain = this.studentChains[studentId];
    if (!chain) {
      throw new Error(`Student chain ${studentId} not found`);
    }

    return chain.chain
      .filter(block => block.transactions.type === 'attendance')
      .map(block => ({
        index: block.index,
        date: block.transactions.date,
        status: block.transactions.status,
        timestamp: block.timestamp,
        hash: block.hash,
        previousHash: block.previousHash,
        nonce: block.nonce
      }));
  }

  // ============== VALIDATION OPERATIONS ==============

  /**
   * Validate entire multi-layer blockchain system
   */
  validateAll() {
    const results = {
      valid: true,
      departments: {},
      classes: {},
      students: {},
      errors: []
    };

    // Validate all department chains (Layer 1)
    for (const [id, chain] of Object.entries(this.departmentChains)) {
      const isValid = chain.isValid();
      results.departments[id] = isValid;
      if (!isValid) {
        results.valid = false;
        results.errors.push(`Department chain ${id} is invalid`);
      }
    }

    // Validate all class chains (Layer 2)
    for (const [id, chain] of Object.entries(this.classChains)) {
      const isValid = chain.isValid();
      results.classes[id] = isValid;
      
      // Check if parent department chain is valid
      const genesisBlock = chain.chain[0];
      const parentHash = genesisBlock.previousHash;
      let parentValid = false;
      
      for (const deptChain of Object.values(this.departmentChains)) {
        if (deptChain.getLatestBlock().hash === parentHash) {
          parentValid = true;
          break;
        }
      }

      if (!isValid || !parentValid) {
        results.valid = false;
        results.errors.push(`Class chain ${id} is invalid or parent link broken`);
      }
    }

    // Validate all student chains (Layer 3)
    for (const [id, chain] of Object.entries(this.studentChains)) {
      const isValid = chain.isValid();
      results.students[id] = isValid;
      
      // Check if parent class chain is valid
      const genesisBlock = chain.chain[0];
      const parentHash = genesisBlock.previousHash;
      let parentValid = false;
      
      for (const classChain of Object.values(this.classChains)) {
        if (classChain.getLatestBlock().hash === parentHash) {
          parentValid = true;
          break;
        }
      }

      if (!isValid || !parentValid) {
        results.valid = false;
        results.errors.push(`Student chain ${id} is invalid or parent link broken`);
      }
    }

    return results;
  }

  /**
   * Get statistics about the blockchain system
   */
  getStatistics() {
    const stats = {
      departments: {
        count: Object.keys(this.departmentChains).length,
        totalBlocks: 0
      },
      classes: {
        count: Object.keys(this.classChains).length,
        totalBlocks: 0
      },
      students: {
        count: Object.keys(this.studentChains).length,
        totalBlocks: 0,
        totalAttendance: 0
      },
      totalBlocks: 0
    };

    // Count department blocks
    for (const chain of Object.values(this.departmentChains)) {
      stats.departments.totalBlocks += chain.chain.length;
    }

    // Count class blocks
    for (const chain of Object.values(this.classChains)) {
      stats.classes.totalBlocks += chain.chain.length;
    }

    // Count student blocks and attendance
    for (const chain of Object.values(this.studentChains)) {
      stats.students.totalBlocks += chain.chain.length;
      stats.students.totalAttendance += chain.chain.filter(
        b => b.transactions.type === 'attendance'
      ).length;
    }

    stats.totalBlocks = stats.departments.totalBlocks + 
                        stats.classes.totalBlocks + 
                        stats.students.totalBlocks;

    return stats;
  }

  /**
   * Export all chains to JSON
   */
  exportToJSON() {
    return {
      departments: Object.keys(this.departmentChains).map(id => ({
        id,
        chain: this.departmentChains[id].toJSON()
      })),
      classes: Object.keys(this.classChains).map(id => ({
        id,
        chain: this.classChains[id].toJSON()
      })),
      students: Object.keys(this.studentChains).map(id => ({
        id,
        chain: this.studentChains[id].toJSON()
      })),
      statistics: this.getStatistics(),
      validation: this.validateAll()
    };
  }
}

module.exports = {
  Block,
  Blockchain,
  BlockchainManager
};