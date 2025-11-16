// server.js - Main Express server with all routes and controllers

const express = require('express');
const cors = require('cors');
const { BlockchainManager } = require('./blockchain');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Initialize Blockchain Manager
const blockchainManager = new BlockchainManager();

// In-memory storage for metadata
const storage = {
  departments: [],
  classes: [],
  students: []
};

// Initialize default departments
function initializeDefaultData() {
  try {
    const defaultDepartments = [
      { id: 'dept_1', name: 'School of Computing', status: 'active' },
      { id: 'dept_2', name: 'School of Software Engineering', status: 'active' }
    ];

    defaultDepartments.forEach(dept => {
      blockchainManager.createDepartmentChain(dept.id, dept.name);
      storage.departments.push(dept);
    });

    // Create 5 classes per department
    defaultDepartments.forEach((dept, deptIndex) => {
      for (let i = 1; i <= 5; i++) {
        const classId = `class_${deptIndex + 1}_${i}`;
        const className = `${dept.name.split(' ')[2]} Class ${i}`;
        
        blockchainManager.createClassChain(classId, className, dept.id);
        storage.classes.push({
          id: classId,
          name: className,
          departmentId: dept.id,
          status: 'active'
        });

        // Create 35 students per class
        for (let j = 1; j <= 35; j++) {
          const studentId = `student_${deptIndex + 1}_${i}_${j}`;
          const rollNo = `${deptIndex + 1}${i}${String(j).padStart(2, '0')}`;
          const studentName = `Student ${rollNo}`;

          blockchainManager.createStudentChain(
            studentId,
            { name: studentName, rollNo },
            classId
          );
          storage.students.push({
            id: studentId,
            name: studentName,
            rollNo,
            classId,
            departmentId: dept.id,
            status: 'active'
          });
        }
      }
    });

    console.log('✅ Default data initialized successfully');
    console.log(`📊 Created: ${storage.departments.length} departments, ${storage.classes.length} classes, ${storage.students.length} students`);
  } catch (error) {
    console.error('❌ Error initializing default data:', error.message);
  }
}

// ==================== DEPARTMENT ROUTES ====================

// Get all departments
app.get('/api/departments', (req, res) => {
  try {
    const activeDepartments = storage.departments.map(dept => {
      const chain = blockchainManager.departmentChains[dept.id];
      const latestBlock = chain ? chain.getLatestBlock() : null;
      
      // Get the most recent status from blockchain
      const blocks = chain ? chain.getAllBlocks() : [];
      let currentStatus = 'active';
      let currentName = dept.name;
      
      for (let i = blocks.length - 1; i >= 0; i--) {
        const tx = blocks[i].transactions;
        if (tx.status === 'deleted') {
          currentStatus = 'deleted';
          break;
        }
        if (tx.name_updated) {
          currentName = tx.name_updated;
          break;
        }
      }

      return {
        ...dept,
        name: currentName,
        status: currentStatus,
        blockchainInfo: {
          totalBlocks: chain ? chain.chain.length : 0,
          latestHash: latestBlock ? latestBlock.hash : null,
          isValid: chain ? chain.isValid() : false
        }
      };
    });

    res.json(activeDepartments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get specific department
app.get('/api/departments/:id', (req, res) => {
  try {
    const dept = storage.departments.find(d => d.id === req.params.id);
    if (!dept) {
      return res.status(404).json({ error: 'Department not found' });
    }

    const chain = blockchainManager.departmentChains[dept.id];
    res.json({
      ...dept,
      blockchainInfo: {
        totalBlocks: chain ? chain.chain.length : 0,
        blocks: chain ? chain.getAllBlocks() : [],
        isValid: chain ? chain.isValid() : false
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create department
app.post('/api/departments', (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Department name is required' });
    }

    const deptId = `dept_${Date.now()}`;
    const newDept = { id: deptId, name, status: 'active' };

    blockchainManager.createDepartmentChain(deptId, name);
    storage.departments.push(newDept);

    res.status(201).json({
      message: 'Department created successfully',
      department: newDept,
      blockchain: blockchainManager.departmentChains[deptId].getLatestBlock()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update department (adds new block)
app.put('/api/departments/:id', (req, res) => {
  try {
    const { name } = req.body;
    const dept = storage.departments.find(d => d.id === req.params.id);
    
    if (!dept) {
      return res.status(404).json({ error: 'Department not found' });
    }

    const block = blockchainManager.updateDepartment(req.params.id, {
      name_updated: name
    });

    // Update in-memory storage
    dept.name = name;

    res.json({
      message: 'Department updated successfully',
      department: dept,
      block
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete department (adds deletion block)
app.delete('/api/departments/:id', (req, res) => {
  try {
    const dept = storage.departments.find(d => d.id === req.params.id);
    if (!dept) {
      return res.status(404).json({ error: 'Department not found' });
    }

    const block = blockchainManager.deleteDepartment(req.params.id);
    dept.status = 'deleted';

    res.json({
      message: 'Department deleted successfully (marked as deleted in blockchain)',
      block
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Search departments
app.get('/api/departments/search/:query', (req, res) => {
  try {
    const query = req.params.query.toLowerCase();
    const results = storage.departments.filter(dept =>
      dept.name.toLowerCase().includes(query) && dept.status !== 'deleted'
    );
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== CLASS ROUTES ====================

// Get all classes (optionally filter by department)
app.get('/api/classes', (req, res) => {
  try {
    const { departmentId } = req.query;
    let classes = storage.classes;

    if (departmentId) {
      classes = classes.filter(c => c.departmentId === departmentId);
    }

    const classesWithBlockchain = classes.map(cls => {
      const chain = blockchainManager.classChains[cls.id];
      const latestBlock = chain ? chain.getLatestBlock() : null;

      // Get current status from blockchain
      const blocks = chain ? chain.getAllBlocks() : [];
      let currentStatus = 'active';
      
      for (let i = blocks.length - 1; i >= 0; i--) {
        const tx = blocks[i].transactions;
        if (tx.status === 'deleted') {
          currentStatus = 'deleted';
          break;
        }
      }

      return {
        ...cls,
        status: currentStatus,
        blockchainInfo: {
          totalBlocks: chain ? chain.chain.length : 0,
          latestHash: latestBlock ? latestBlock.hash : null,
          parentHash: chain ? chain.chain[0].previousHash : null,
          isValid: chain ? chain.isValid() : false
        }
      };
    });

    res.json(classesWithBlockchain);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get specific class
app.get('/api/classes/:id', (req, res) => {
  try {
    const cls = storage.classes.find(c => c.id === req.params.id);
    if (!cls) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const chain = blockchainManager.classChains[cls.id];
    res.json({
      ...cls,
      blockchainInfo: {
        totalBlocks: chain ? chain.chain.length : 0,
        blocks: chain ? chain.getAllBlocks() : [],
        isValid: chain ? chain.isValid() : false
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create class
app.post('/api/classes', (req, res) => {
  try {
    const { name, departmentId } = req.body;
    
    if (!name || !departmentId) {
      return res.status(400).json({ error: 'Name and departmentId are required' });
    }

    // Verify department exists
    const dept = storage.departments.find(d => d.id === departmentId);
    if (!dept) {
      return res.status(404).json({ error: 'Department not found' });
    }

    const classId = `class_${Date.now()}`;
    const newClass = { id: classId, name, departmentId, status: 'active' };

    blockchainManager.createClassChain(classId, name, departmentId);
    storage.classes.push(newClass);

    res.status(201).json({
      message: 'Class created successfully',
      class: newClass,
      blockchain: blockchainManager.classChains[classId].getLatestBlock()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update class
app.put('/api/classes/:id', (req, res) => {
  try {
    const { name } = req.body;
    const cls = storage.classes.find(c => c.id === req.params.id);
    
    if (!cls) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const block = blockchainManager.updateClass(req.params.id, {
      name_updated: name
    });

    cls.name = name;

    res.json({
      message: 'Class updated successfully',
      class: cls,
      block
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete class
app.delete('/api/classes/:id', (req, res) => {
  try {
    const cls = storage.classes.find(c => c.id === req.params.id);
    if (!cls) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const block = blockchainManager.deleteClass(req.params.id);
    cls.status = 'deleted';

    res.json({
      message: 'Class deleted successfully',
      block
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Search classes
app.get('/api/classes/search/:query', (req, res) => {
  try {
    const query = req.params.query.toLowerCase();
    const results = storage.classes.filter(cls =>
      cls.name.toLowerCase().includes(query) && cls.status !== 'deleted'
    );
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== STUDENT ROUTES ====================

// Get all students (optionally filter by class or department)
app.get('/api/students', (req, res) => {
  try {
    const { classId, departmentId } = req.query;
    let students = storage.students;

    if (classId) {
      students = students.filter(s => s.classId === classId);
    } else if (departmentId) {
      students = students.filter(s => s.departmentId === departmentId);
    }

    const studentsWithBlockchain = students.map(student => {
      const chain = blockchainManager.studentChains[student.id];
      const latestBlock = chain ? chain.getLatestBlock() : null;

      // Get current status from blockchain
      const blocks = chain ? chain.getAllBlocks() : [];
      let currentStatus = 'active';
      
      for (let i = blocks.length - 1; i >= 0; i--) {
        const tx = blocks[i].transactions;
        if (tx.status === 'deleted') {
          currentStatus = 'deleted';
          break;
        }
      }

      // Count attendance records
      const attendanceCount = blocks.filter(b => 
        b.transactions.type === 'attendance'
      ).length;

      return {
        ...student,
        status: currentStatus,
        attendanceCount,
        blockchainInfo: {
          totalBlocks: chain ? chain.chain.length : 0,
          latestHash: latestBlock ? latestBlock.hash : null,
          parentHash: chain ? chain.chain[0].previousHash : null,
          isValid: chain ? chain.isValid() : false
        }
      };
    });

    res.json(studentsWithBlockchain);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get specific student
app.get('/api/students/:id', (req, res) => {
  try {
    const student = storage.students.find(s => s.id === req.params.id);
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const chain = blockchainManager.studentChains[student.id];
    const attendance = blockchainManager.getStudentAttendance(student.id);

    res.json({
      ...student,
      attendance,
      blockchainInfo: {
        totalBlocks: chain ? chain.chain.length : 0,
        blocks: chain ? chain.getAllBlocks() : [],
        isValid: chain ? chain.isValid() : false
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create student
app.post('/api/students', (req, res) => {
  try {
    const { name, rollNo, classId } = req.body;
    
    if (!name || !rollNo || !classId) {
      return res.status(400).json({ error: 'Name, rollNo, and classId are required' });
    }

    // Verify class exists
    const cls = storage.classes.find(c => c.id === classId);
    if (!cls) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const studentId = `student_${Date.now()}`;
    const newStudent = {
      id: studentId,
      name,
      rollNo,
      classId,
      departmentId: cls.departmentId,
      status: 'active'
    };

    blockchainManager.createStudentChain(studentId, { name, rollNo }, classId);
    storage.students.push(newStudent);

    res.status(201).json({
      message: 'Student created successfully',
      student: newStudent,
      blockchain: blockchainManager.studentChains[studentId].getLatestBlock()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update student
app.put('/api/students/:id', (req, res) => {
  try {
    const { name, rollNo } = req.body;
    const student = storage.students.find(s => s.id === req.params.id);
    
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const updates = {};
    if (name) updates.name_updated = name;
    if (rollNo) updates.rollNo_updated = rollNo;

    const block = blockchainManager.updateStudent(req.params.id, updates);

    if (name) student.name = name;
    if (rollNo) student.rollNo = rollNo;

    res.json({
      message: 'Student updated successfully',
      student,
      block
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete student
app.delete('/api/students/:id', (req, res) => {
  try {
    const student = storage.students.find(s => s.id === req.params.id);
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const block = blockchainManager.deleteStudent(req.params.id);
    student.status = 'deleted';

    res.json({
      message: 'Student deleted successfully',
      block
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Search students
app.get('/api/students/search/:query', (req, res) => {
  try {
    const query = req.params.query.toLowerCase();
    const results = storage.students.filter(student =>
      (student.name.toLowerCase().includes(query) ||
       student.rollNo.toLowerCase().includes(query)) &&
      student.status !== 'deleted'
    );
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== ATTENDANCE ROUTES ====================

// Mark attendance
app.post('/api/attendance', (req, res) => {
  try {
    const { studentId, status, date, remarks } = req.body;

    if (!studentId || !status) {
      return res.status(400).json({ error: 'studentId and status are required' });
    }

    if (!['Present', 'Absent', 'Leave'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Must be Present, Absent, or Leave' });
    }

    const student = storage.students.find(s => s.id === studentId);
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const block = blockchainManager.markAttendance(studentId, {
      status,
      date: date || new Date().toISOString().split('T')[0],
      remarks: remarks || ''
    });

    res.status(201).json({
      message: 'Attendance marked successfully',
      student: student.name,
      status,
      block
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get attendance for a student
app.get('/api/attendance/student/:studentId', (req, res) => {
  try {
    const attendance = blockchainManager.getStudentAttendance(req.params.studentId);
    res.json(attendance);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get attendance for a class
app.get('/api/attendance/class/:classId', (req, res) => {
  try {
    const { date } = req.query;
    const students = storage.students.filter(s => s.classId === req.params.classId);
    
    const classAttendance = students.map(student => {
      const attendance = blockchainManager.getStudentAttendance(student.id);
      const filtered = date 
        ? attendance.filter(a => a.date === date)
        : attendance;
      
      return {
        student: {
          id: student.id,
          name: student.name,
          rollNo: student.rollNo
        },
        attendance: filtered
      };
    });

    res.json(classAttendance);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get attendance for a department
app.get('/api/attendance/department/:departmentId', (req, res) => {
  try {
    const { date } = req.query;
    const students = storage.students.filter(s => s.departmentId === req.params.departmentId);
    
    const deptAttendance = students.map(student => {
      const cls = storage.classes.find(c => c.id === student.classId);
      const attendance = blockchainManager.getStudentAttendance(student.id);
      const filtered = date 
        ? attendance.filter(a => a.date === date)
        : attendance;
      
      return {
        student: {
          id: student.id,
          name: student.name,
          rollNo: student.rollNo,
          class: cls ? cls.name : 'Unknown'
        },
        attendance: filtered
      };
    });

    res.json(deptAttendance);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get today's attendance
app.get('/api/attendance/today', (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const todayAttendance = [];

    storage.students.forEach(student => {
      const attendance = blockchainManager.getStudentAttendance(student.id);
      const todayRecords = attendance.filter(a => a.date === today);
      
      if (todayRecords.length > 0) {
        const cls = storage.classes.find(c => c.id === student.classId);
        const dept = storage.departments.find(d => d.id === student.departmentId);
        
        todayAttendance.push({
          student: {
            id: student.id,
            name: student.name,
            rollNo: student.rollNo,
            class: cls ? cls.name : 'Unknown',
            department: dept ? dept.name : 'Unknown'
          },
          records: todayRecords
        });
      }
    });

    res.json({
      date: today,
      totalRecords: todayAttendance.length,
      attendance: todayAttendance
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== BLOCKCHAIN ROUTES ====================

// Validate all blockchains
app.get('/api/blockchain/validate', (req, res) => {
  try {
    const validation = blockchainManager.validateAll();
    res.json(validation);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get blockchain statistics
app.get('/api/blockchain/stats', (req, res) => {
  try {
    const stats = blockchainManager.getStatistics();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Export all blockchains
app.get('/api/blockchain/export', (req, res) => {
  try {
    const exportData = blockchainManager.exportToJSON();
    res.json(exportData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get specific blockchain
app.get('/api/blockchain/:type/:id', (req, res) => {
  try {
    const { type, id } = req.params;
    let chain;

    switch (type) {
      case 'department':
        chain = blockchainManager.departmentChains[id];
        break;
      case 'class':
        chain = blockchainManager.classChains[id];
        break;
      case 'student':
        chain = blockchainManager.studentChains[id];
        break;
      default:
        return res.status(400).json({ error: 'Invalid blockchain type' });
    }

    if (!chain) {
      return res.status(404).json({ error: 'Blockchain not found' });
    }

    res.json(chain.toJSON());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== SERVER ====================

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    blockchainStats: blockchainManager.getStatistics()
  });
});

// Initialize and start server
initializeDefaultData();

app.listen(PORT, () => {
  console.log(`\n🚀 BAMS Server running on http://localhost:${PORT}`);
  console.log(`📊 API endpoints available at http://localhost:${PORT}/api`);
  console.log(`✅ Blockchain system initialized\n`);
});

module.exports = app;